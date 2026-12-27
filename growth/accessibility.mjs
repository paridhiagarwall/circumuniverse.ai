import { chromium, expect } from "@playwright/test";

const target = new URL(process.env.GROWTH_URL || "http://127.0.0.1:4317");
const query = "Pune";
const isSearch = (url) =>
  url.pathname === "/v1/state" && url.searchParams.get("q") === query;
const allowed = (url, method) =>
  url.origin === target.origin &&
  method === "GET" &&
  (!url.pathname.startsWith("/v1/") || url.pathname === "/v1/state");

async function audit(page) {
  await expect(page).toHaveTitle(/\S/);
  await expect(page.locator("html")).toHaveAttribute("lang", /\S/);
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, "Horizontal overflow").toBeLessThanOrEqual(
    page.viewportSize().width,
  );
  for (const control of await page
    .locator(
      "button:visible, input:visible, select:visible, textarea:visible, a[href]:visible",
    )
    .all()) {
    await expect(control).toHaveAccessibleName(/\S/, { timeout: 500 });
  }
}

async function tabTo(page, control) {
  await expect(control).toBeVisible();
  for (let i = 0; i < 30; i++) {
    if (await control.evaluate((el) => el === document.activeElement)) {
      await expect(control).toBeInViewport();
      expect(
        await control.evaluate((el) => {
          const css = getComputedStyle(el);
          return (
            el.matches(":focus-visible") &&
            ((css.outlineStyle !== "none" &&
              parseFloat(css.outlineWidth) > 0) ||
              css.boxShadow !== "none")
          );
        }),
        "Expected a keyboard focus indicator",
      ).toBe(true);
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw Error("Tab did not reach " + control);
}

async function auth(page, entry, title, fields) {
  await tabTo(page, page.getByRole("button", { name: entry, exact: true }));
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await audit(page);
  const form = page.locator("main form");
  for (const name of fields) {
    const control = form.locator('[name="' + name + '"]');
    await tabTo(page, control);
    expect(await control.evaluate((el) => el.labels.length)).toBeGreaterThan(0);
  }
  await expect(form.locator("[name=email]")).toHaveAttribute("type", "email");
  await expect(form.locator("[name=password]")).toHaveAttribute(
    "type",
    "password",
  );
  await tabTo(page, form.getByRole("button", { name: title, exact: true }));
}

async function retry(page) {
  const search = page.getByRole("textbox", { name: "Search marketplace" });
  await tabTo(page, search);
  await page.keyboard.type(query);
  // Fail only the first filtered read, leaving the shell and other tests online.
  await page.route(isSearch, (route) => route.abort("internetdisconnected"), {
    times: 1,
  });
  await Promise.all([
    page.waitForEvent("requestfailed", (req) => isSearch(new URL(req.url()))),
    page.keyboard.press("Enter"),
  ]);
  const alert = page.getByRole("alert");
  await expect(alert).toContainText(/\S/);
  const button = page.getByRole("button", { name: /retry|try again/i });
  await tabTo(page, button);
  const [response] = await Promise.all([
    page.waitForResponse((res) => isSearch(new URL(res.url()))),
    page.keyboard.press("Enter"),
  ]);
  expect(response.ok()).toBe(true);
  await expect(alert).toBeHidden();
  await expect(search).toHaveValue(query);
  await expect(
    page.getByRole("heading", { name: /Results for.*Pune/i }),
  ).toBeVisible();
}

const cases = [
  ["Marketplace", audit],
  ["Sign in", (p) => auth(p, "Sign in", "Sign in", ["email", "password"])],
  [
    "Register",
    (p) =>
      auth(p, "Join free", "Register", [
        "kind",
        "name",
        "city",
        "email",
        "password",
      ]),
  ],
  ["Offline search retry", retry],
];

const browser = await chromium.launch();
try {
  for (const [label, check] of cases) {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: "block",
    });
    const errors = [];
    try {
      await context.route("**/*", (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (allowed(url, req.method())) return route.continue();
        errors.push("Blocked " + req.method() + " " + url.pathname);
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(new URL("/app/", target).href, { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { name: "Marketplace", exact: true }),
      ).toBeVisible();
      await check(page);
    } catch (error) {
      errors.push(error.message);
    } finally {
      await context.close();
    }
    if (errors.length) {
      console.error("FAIL", label, errors.join("\n"));
      process.exitCode = 1;
    } else console.log("PASS", label);
  }
} finally {
  await browser.close();
}
