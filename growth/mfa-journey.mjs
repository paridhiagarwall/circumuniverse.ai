import { expect } from "@playwright/test";
import { fixtureToken } from "../backend/growth/fixture-mail.js";
import { launch } from "./browser.mjs";
import { randomBytes } from "node:crypto";
import { code, decodeSecret } from "../backend/growth/totp.js";

const url = process.env.GROWTH_URL || "http://127.0.0.1:4317";
const password = process.env.DEMO_PASSWORD;
if (!password) throw Error("DEMO_PASSWORD required");
const browser = await launch();
const errors = [];
const suffix = randomBytes(10).toString("hex");
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).last().click();
const fill = async (p, values) => {
  for (const [name, value] of Object.entries(values))
    await p.locator(`[name="${name}"]`).fill(value);
};
async function register(label) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "/app/");
  await click(page, "Join free");
  const email = `mfa-${label}-${suffix}@example.test`;
  await page.selectOption("[name=kind]", "buyer");
  await fill(page, {
    name: `MFA ${label} ${suffix}`,
    city: "Pune",
    evidence: `Synthetic ${suffix}`,
    email,
    password,
  });
  await click(page, "Register");
  await expect(page.getByRole("status")).toContainText("Check your email");
  await page.locator("[name=token]").fill(await fixtureToken(email));
  await page.locator("[name=password]").fill(password);
  await click(page, "Confirm email");
  await expect(page.getByRole("status")).toContainText("Email confirmed");
  await click(page, "Account security");
  await expect(
    page.getByText("MFA: Not enabled", { exact: false }),
  ).toBeVisible();
  return { page, email };
}
async function login(page, email, recoveryCode) {
  await fill(page, { email, password, recoveryCode });
  await click(page, "Sign in");
}
try {
  const a = await register("first");
  const b = await register("second");
  await fill(a.page, { password });
  await click(a.page, "Start MFA setup");
  const secret = await a.page.getByTestId("mfa-secret").textContent();
  const key = decodeSecret(secret);
  await fill(a.page, {
    password,
    otp: code(key, Math.floor(Date.now() / 30000)),
  });
  await click(a.page, "Enable MFA");
  const codes = a.page
    .getByRole("list", { name: "Recovery codes" })
    .locator("code");
  await expect(codes.first()).toBeVisible();
  const recoveryCodes = await codes.allTextContents();
  expect(recoveryCodes.length).toBeGreaterThan(2);
  expect(new Set(recoveryCodes).size).toBe(recoveryCodes.length);
  // Enrollment revokes the cookie, but the one-time codes must stay visible.
  const status = await a.page.evaluate(
    async () =>
      (
        await fetch("/v1/mfa_status", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Workspace": "growth",
          },
          body: "{}",
        })
      ).status,
  );
  expect(status).toBe(401);
  await expect(codes.first()).toBeVisible();
  const stored = await a.page.evaluate(() =>
    JSON.stringify({ ...localStorage }),
  );
  expect(stored).not.toContain(secret);
  for (const value of recoveryCodes) expect(stored).not.toContain(value);
  expect(a.page.url()).not.toContain(secret);
  await expect(
    b.page.getByText("MFA: Not enabled", { exact: false }),
  ).toBeVisible();
  await click(a.page, "Done, I saved my codes");
  await expect(
    a.page.getByRole("list", { name: "Recovery codes" }),
  ).toHaveCount(0);
  await login(a.page, a.email, recoveryCodes[0]);
  await expect(a.page.getByRole("status")).toContainText("Signed in");
  await a.page.getByRole("button", { name: /account menu/ }).click();
  await click(a.page, "Sign out");
  await click(a.page, "Sign in");
  await login(a.page, a.email, recoveryCodes[0]);
  await expect(a.page.getByRole("alert")).toBeVisible();
  await expect(
    a.page.getByRole("button", { name: "Account security", exact: true }),
  ).toHaveCount(0);
  await login(a.page, a.email, recoveryCodes[1]);
  await expect(a.page.getByRole("status")).toContainText("Signed in");
  await click(a.page, "Account security");
  await expect(
    a.page.getByText("MFA: Enabled", { exact: false }),
  ).toBeVisible();
  await fill(a.page, { password, recoveryCode: recoveryCodes[2] });
  await click(a.page, "Disable MFA");
  await expect(a.page.getByRole("status")).toContainText("MFA disabled");
  await login(a.page, a.email, "");
  await expect(a.page.getByRole("status")).toContainText("Signed in");
  // The independent pending account can enroll and abandon setup without approval.
  await fill(b.page, { password });
  await click(b.page, "Start MFA setup");
  await expect(b.page.getByTestId("mfa-secret")).toBeVisible();
  expect(await b.page.getByTestId("mfa-secret").textContent()).not.toBe(secret);
  await click(b.page, "Discover");
  await expect(b.page.getByTestId("mfa-secret")).toHaveCount(0);
  await click(b.page, "Account security");
  await expect(
    b.page.getByText("A setup is pending.", { exact: false }),
  ).toBeVisible();
  await expect(b.page.getByTestId("mfa-secret")).toHaveCount(0);
  expect(errors).toEqual([]);
  console.log(
    "MFA browser journey passed: pending accounts, enrollment, retained codes, revocation, recovery login/reuse denial, disable and independent setup.",
  );
} finally {
  await browser.close();
}
