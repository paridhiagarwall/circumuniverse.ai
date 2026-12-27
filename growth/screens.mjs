// Opens every workspace page as each demo role, on a desktop and a phone, and saves a picture.
// Usage: bash growth/stack.sh 4990 'node growth/screens.mjs <folder>'
import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { fixtureOtp } from "../backend/growth/fixture-mail.js";
const base = process.env.GROWTH_URL || "http://127.0.0.1:4317";
const folder = process.argv[2];
if (!folder || !process.env.DEMO_PASSWORD) throw Error("Give a folder and DEMO_PASSWORD");
await mkdir(folder, { recursive: true });
const browser = await chromium.launch();
const problems = [];
try {
  for (const role of ["vendor", "procurement", "admin"]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    page.on("pageerror", (e) => problems.push(`${role}: ${e.message}`));
    await page.goto(base + "/app/#/sign-in");
    await page.locator("[name=email]").fill(role + "@example.test");
    await page.locator("[name=password]").fill(process.env.DEMO_PASSWORD);
    if (role === "admin") await page.locator("[name=otp]").fill(await fixtureOtp("admin@example.test"));
    await page.locator("main form").getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("status")).toContainText("Signed in");
    const menu = page.getByRole("navigation", { name: "Workspace" });
    const names = (await menu.getByRole("button").allTextContents()).map((n) => n.replace(/\s*\(?\d+\)?$/, "").trim()).filter(Boolean);
    for (const name of names) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await menu.getByRole("button", { name: new RegExp("^" + name.replace(/[^\w ]/g, ".") + "( \\(\\d+\\))?$") }).first().click();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText("Loading…")).toHaveCount(0);
      const file = `${folder}/${role}-${name.toLowerCase().replace(/\W+/g, "-")}`;
      for (const [label, width] of [["desktop", 1440], ["phone", 390]]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(150);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth);
        if (wide > width) problems.push(`${role} ${name}: ${wide} px wide at ${width} px`);
        await page.screenshot({ path: `${file}-${label}.png` });
      }
    }
    console.log(role, names.length, "pages");
    await page.close();
  }
} finally {
  await browser.close();
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
