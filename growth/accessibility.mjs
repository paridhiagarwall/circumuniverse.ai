import { chromium, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fixtureOtp } from "../backend/growth/fixture-mail.js";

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
  for (let i = 0; i < 60; i++) {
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

// Signed-in workspace: axe rules in both themes, four widths, and the sales pages by keyboard.
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const password = process.env.DEMO_PASSWORD;
if (!password) throw Error("DEMO_PASSWORD required");
async function rules(page, label) {
  if (!(await page.evaluate(() => "axe" in window))) await page.evaluate(axe);
  const found = await page.evaluate(() =>
    window.axe
      .run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })
      .then((r) => r.violations.map((v) => v.id + " " + v.nodes.map((n) => n.target).join(" | "))),
  );
  expect(found, label).toEqual([]);
}
// Names the page and the requests without an answer, because the text alone does not say what is slow.
const waiting = new WeakMap();
async function loaded(page, name = page.url()) {
  try {
    await expect(page.getByText("Loading…")).toHaveCount(0);
  } catch (error) {
    throw Error(`${name} still loads. No answer yet: ${[...waiting.get(page)].map((r) => new URL(r.url()).pathname).join(", ") || "none"}. ${error.message}`, { cause: error });
  }
}
async function signIn(browser, email, problems, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", bypassCSP: true, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const open = new Set();
  waiting.set(page, open);
  page.on("request", (r) => open.add(r));
  for (const end of ["requestfinished", "requestfailed"]) page.on(end, (r) => open.delete(r));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto(new URL("/app/#/sign-in", target).href);
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(password);
  const send = async () => {
    if (email.startsWith("admin")) await page.locator("[name=otp]").fill(await fixtureOtp(email));
    await page.locator("main form").getByRole("button", { name: "Sign in" }).click();
    // The message goes away for a moment while the workspace file loads, so wait for the result and not for any message.
    const refused = page.locator("main > [role=alert]");
    await expect(page.getByText("Signed in", { exact: true }).or(refused).first()).toBeVisible();
    return !(await refused.isVisible());
  };
  // Each code works once, so a code used by an earlier suite needs the next 30-second window.
  if (!(await send())) {
    await page.waitForTimeout(31000);
    await send();
  }
  await expect(page.getByRole("status")).toContainText("Signed in");
  return page;
}
const go = async (page, name) => {
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: new RegExp("^" + name + "( \\(\\d+\\))?$") }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await loaded(page, name);
};
async function sales(page) {
  // Contacts: add two people who share a company, then import and export.
  await go(page, "Contacts");
  const add = async (name, email) => {
    await page.getByRole("button", { name: "Add contact", exact: true }).click();
    const box = page.getByRole("dialog", { name: "Add a contact" });
    await expect(box.getByLabel("Name")).toBeFocused();
    await box.getByLabel("Name").fill(name);
    await box.getByLabel("Company (optional)").fill("Rao Traders");
    await box.getByLabel("Email (optional)").fill(email);
    await rules(page, "contact form");
    await box.getByRole("button", { name: "Save contact" }).click();
    await expect(page.getByRole("status")).toContainText(name + " saved");
  };
  await add("Asha Rao", "asha@example.test");
  await add("Vikram Rao", "vikram@example.test");
  await expect(page.getByRole("status")).toContainText("Asha Rao, Rao Traders");
  await page.getByRole("button", { name: "Import CSV" }).click();
  const box = page.getByRole("dialog", { name: "Import contacts" });
  await box.getByLabel("CSV file").setInputFiles({
    name: "people.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('Name,Company,Email,Phone\n"=HYPERLINK(1)",Mehta Mills,mehta@example.test,+91 98765 43210\nAsha again,,asha@example.test,\n,No name,,\n'),
  });
  await expect(box.getByRole("cell", { name: "Mehta Mills" })).toBeVisible();
  await rules(page, "import");
  await box.getByRole("checkbox").check();
  await box.getByRole("button", { name: "Import contacts" }).click();
  await expect(page.getByRole("dialog", { name: "Import finished" })).toContainText("in row 3");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  const text = readFileSync(await file.path(), "utf8");
  expect(text).toContain("'=HYPERLINK(1)");
  expect(text).toContain("'+91 98765 43210");
  // A deal from a contact, then the pipeline.
  await page.getByRole("button", { name: "Add deal with Asha Rao" }).click();
  const deal = page.getByRole("dialog", { name: "New deal with Asha Rao" });
  await deal.getByLabel("Deal title").fill("Yearly cartons");
  await deal.getByLabel("Value (₹, optional)").fill("52000");
  await deal.getByRole("button", { name: "Add deal" }).click();
  const panel = page.getByRole("dialog", { name: "Yearly cartons" });
  await expect(panel.getByText("Created: Added by hand")).toBeVisible();
  await expect(page).toHaveURL(/#\/pipeline\?deal=\d+$/);
  await panel.getByLabel("Private note").fill("Wants samples first");
  await panel.getByRole("button", { name: "Add note" }).click();
  await expect(panel.getByRole("listitem").filter({ hasText: "Wants samples first" })).toBeVisible();
  await panel.getByLabel("Next step").fill("Send samples");
  await panel.getByLabel("Due (optional)").fill("2020-01-31");
  await panel.getByRole("button", { name: "Add task" }).click();
  await expect(panel.getByRole("checkbox", { name: /Send samples/ })).toBeVisible();
  await rules(page, "deal");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  const column = (name) => page.locator(".column").filter({ has: page.getByRole("heading", { name: new RegExp("^" + name) }) });
  const card = (name) => column(name).getByRole("listitem").filter({ hasText: "Yearly cartons" });
  // Drag by pointer.
  await card("New").dragTo(column("Qualified"));
  await expect(card("Qualified")).toBeVisible();
  await expect(column("Qualified")).toContainText("₹52,000");
  // Move by keyboard only. Lost needs a reason.
  const mover = page.getByRole("button", { name: "Move to… Yearly cartons" });
  await mover.focus();
  await page.keyboard.press("Enter");
  const move = page.getByRole("dialog", { name: "Move Yearly cartons" });
  await expect(move.getByRole("radio", { name: "New" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(move.getByRole("radio", { name: "Lost" })).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(move).toBeVisible();
  await rules(page, "move");
  await move.getByLabel("Reason for losing this deal").fill("Price");
  await page.keyboard.press("Enter");
  await expect(card("Lost")).toContainText("Lost: Price");
  // Someone else reopens the deal first. The old version is refused and explained.
  await mover.click();
  await page.evaluate(async () => {
    const send = (name, body) =>
      fetch("/v1/" + name, { method: "POST", headers: { "Content-Type": "application/json", "X-Workspace": "growth" }, body: JSON.stringify(body) }).then((r) => r.json());
    const found = (await send("crm_board", { q: "Yearly cartons" })).deals[0];
    await send("crm_move", { id: found.id, stage: "contacted", version: found.version });
  });
  await move.getByRole("radio", { name: "Contacted" }).check();
  await move.getByRole("button", { name: "Move deal" }).click();
  await expect(page.getByRole("alert")).toContainText("Someone changed it after you opened it");
  await expect(card("Contacted")).toBeVisible();
  // Filters, a saved view and the table.
  await page.getByLabel("Priority").selectOption("high");
  await expect(page.getByRole("heading", { name: "No deals match these filters" })).toBeVisible();
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByLabel("Name for the current filters").fill("Hot");
  await page.getByRole("button", { name: "Save view" }).click();
  await rules(page, "saved views");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Saved views (1)" })).toBeFocused();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Table view" }).click();
  await expect(page.getByRole("row", { name: /Yearly cartons/ })).toContainText("₹52,000");
  await rules(page, "deal table");
  await page.reload();
  await page.getByRole("button", { name: "Saved views (1)" }).click();
  await page.getByRole("button", { name: "Hot", exact: true }).click();
  await expect(page.getByLabel("Priority")).toHaveValue("high");
  // Tasks: the past date is late, then done.
  await go(page, "Tasks");
  await expect(page.locator("section.late")).toContainText("Send samples");
  await page.getByRole("checkbox", { name: /Send samples/ }).click();
  await expect(page.getByRole("heading", { name: /^Done in the last 14 days/ })).toBeVisible();
  // A task can change and go. A contact is deleted from its edit window.
  await page.locator("summary", { hasText: "Change Send samples" }).click();
  await page.getByLabel("Task", { exact: true }).fill("Send three samples");
  await rules(page, "task editor");
  await page.getByRole("button", { name: "Save task" }).click();
  await page.locator("summary", { hasText: "Change Send three samples" }).click();
  await page.getByRole("button", { name: "Delete task" }).click();
  await expect(page.getByText("Send three samples")).toHaveCount(0);
  await go(page, "Contacts");
  await page.getByRole("button", { name: "Add contact", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Short Stay");
  await page.getByRole("dialog").getByRole("button", { name: "Save contact" }).click();
  await page.getByRole("button", { name: "Edit Short Stay" }).click();
  await page.getByRole("dialog").locator("summary", { hasText: "Delete this contact" }).click();
  await rules(page, "delete contact");
  await page.getByRole("button", { name: "Delete Short Stay" }).click();
  await expect(page.getByText("Short Stay deleted.")).toBeVisible();
  // Quick find by keyboard: a page, a deal and an offer search.
  await page.keyboard.press("Control+k");
  const find = page.getByRole("combobox", { name: "Find a page, offer, deal or person" });
  await expect(find).toBeFocused();
  await page.keyboard.type("yearly");
  await expect(page.getByRole("option", { name: /Yearly cartons/ })).toBeVisible();
  await rules(page, "quick find");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: /Yearly cartons/ })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
}
async function shell(page) {
  const side = page.getByRole("navigation", { name: "Workspace" });
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await expect(side.getByRole("button", { name: "Leads", exact: true })).toBeVisible();
  await rules(page, "collapsed sidebar");
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  const account = page.getByRole("button", { name: /account menu/ });
  for (const theme of ["Dark", "Light"]) {
    await account.click();
    await page.getByLabel(theme).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
    await rules(page, "account menu " + theme);
    await page.keyboard.press("Escape");
    await expect(account).toBeFocused();
  }
  await page.getByRole("button", { name: /^Latest notices/ }).click();
  await rules(page, "notices");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 720 });
  const opener = page.getByRole("button", { name: "Open navigation" });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
  await rules(page, "navigation drawer");
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await expect(side).toHaveCount(0);
}
// Every page and open panel: no overflow at four widths, and no axe finding at two widths in both themes.
async function everywhere(page, name) {
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
    for (const width of [320, 768, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name + " at " + width).toBeLessThanOrEqual(0);
      if (width === 320 || width === 1440) await rules(page, [name, theme, width].join(" "));
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
}
// The owner leaves a campaign and a ticket, so staff pages have a record to open.
async function owner(page) {
  await sales(page);
  await go(page, "Advertising");
  await page.getByText("Request a campaign", { exact: true }).click();
  for (const [name, value] of Object.entries({ objective: "Launch", audience: "Pune", budget: "3000", days: "7" })) await page.locator(`[name=${name}]`).fill(value);
  await everywhere(page, "campaign request");
  await page.getByRole("button", { name: "Request campaign" }).click();
  await page.getByRole("button", { name: /^Open campaign/ }).first().click();
  await expect(page.getByRole("heading", { name: /^Campaign \d+$/ })).toBeVisible();
  await loaded(page);
  await everywhere(page, "campaign, customer view");
  await go(page, "Help");
  await page.getByLabel("Subject").fill("Invoice copy");
  await page.getByLabel("What happened?").fill("Please send the last invoice.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Invoice copy" })).toBeVisible();
  await page.getByText("Messages (1)").click();
  await everywhere(page, "ticket, customer view");
  await go(page, "Membership");
  await page.getByRole("button", { name: "Choose Growth" }).click();
  await expect(page.getByRole("dialog", { name: "Change to Growth" })).toContainText("Due now");
  await everywhere(page, "plan preview");
  await page.getByRole("button", { name: "Confirm ₹1,499" }).click();
  await expect(page.getByRole("heading", { name: "Growth plan" })).toBeVisible();
}
async function staff(page) {
  const open = async (name, control, label) => {
    await go(page, name);
    await control.first().click();
    await loaded(page);
    await everywhere(page, label);
  };
  await open("Advertising", page.locator("main").getByRole("button", { name: /^Open campaign/ }), "campaign, staff view");
  await open("Customers", page.locator("main").getByRole("button", { name: /^Open / }), "customer");
  await open("Segments", page.locator("main").getByRole("button", { name: "New segment" }), "segment editor");
  await open("Journeys", page.locator("main").getByRole("button", { name: /^Open / }), "journey editor");
  await open("Accounts", page.locator("main").getByRole("button", { name: /^Open / }), "account");
  await open("Support desk", page.locator("main").getByRole("button", { name: /^Open ticket/ }), "ticket, staff view");
}
async function market(page) {
  await page.getByText("Filters and order").click();
  await page.getByLabel("Supplier city").fill("pune");
  await page.getByLabel("Highest unit price (₹)").fill("400");
  await page.getByLabel("Sort by").selectOption("price");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/city=pune&maxPrice=400&sort=price$/);
  await expect(page.locator(".offer h3")).toHaveText(["Corrugated cartons", "Deep groove bearing"]);
  await rules(page, "marketplace filters");
  await page.reload();
  await expect(page.locator(".offer")).toHaveCount(2);
  const offer = page.locator(".offer").first();
  await offer.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByRole("status")).toContainText("Product saved");
  await offer.getByRole("button", { name: "Remove saved product" }).click();
  await expect(offer.getByRole("button", { name: "Save product" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".offer")).not.toHaveCount(2);
}
const workspaces = [
  ["owner@example.test", { before: owner, after: shell }],
  ["buyer@example.test", { before: market }],
];
if (process.env.GROWTH_DEMO_FACTORS || process.env.GROWTH_MAIL_CONTAINER) workspaces.push(["admin@example.test", { after: staff }]);
else console.log("SKIP workspace admin@example.test: no code source in this environment");
const engine = await chromium.launch();
try {
  for (const [email, { before, after }] of workspaces) {
    const problems = [];
    try {
      const page = await signIn(engine, email, problems);
      await before?.(page);
      const names = await page
        .getByRole("navigation", { name: "Workspace" })
        .getByRole("button")
        .evaluateAll((all) => all.map((b) => b.textContent.replace(/ \(\d+\)$/, "")));
      expect(new Set(names).size, "Page names appear once").toBe(names.length);
      for (const name of names) {
        await go(page, name);
        await everywhere(page, name);
      }
      await after?.(page);
      expect(problems).toEqual([]);
      console.log("PASS workspace", email, names.length, "pages");
      await page.context().close();
    } catch (error) {
      console.error("FAIL workspace", email, error.message);
      process.exitCode = 1;
    }
  }
} finally {
  await engine.close();
}
