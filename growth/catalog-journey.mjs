// Browser check of the Products and Compare pages. Run through growth/stack.sh.
import { expect } from "@playwright/test";
import { launch } from "./browser.mjs";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const url = process.env.GROWTH_URL || "http://127.0.0.1:4317", pass = process.env.DEMO_PASSWORD;
if (!pass) throw Error("DEMO_PASSWORD required");
const browser = await launch(), errors = [];
const click = (p, name) => p.getByRole("button", { name, exact: true }).last().click();
const says = (p, text) => expect(p.getByText(text, { exact: false }).first()).toBeVisible();
async function session(name) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(url + "/app/");
  await click(p, "Sign in");
  await p.locator('[name="email"]').fill(name + "@example.test");
  await p.locator('[name="password"]').fill(pass);
  await click(p, "Sign in");
  await says(p, "Signed in");
  return p;
}
// The page itself must not scroll sideways, in either theme.
async function fits(p, name) {
  for (const width of [320, 1440])
    for (const theme of ["light", "dark"]) {
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      expect(await p.evaluate(() => document.documentElement.scrollWidth), `${name} at ${width}`).toBeLessThanOrEqual(width);
      for (const control of await p.locator("main").locator("button:visible, input:visible, select:visible").all()) await expect(control).toHaveAccessibleName(/\S/);
      await p.evaluate(axe);
      const issues = await p.evaluate(async () => (await window.axe.run(document.querySelector(".catalog"), { resultTypes: ["violations"] })).violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " " + (n.any[0]?.message ?? "")).join(" | ")));
      expect(issues, `${name} at ${width}, ${theme}`).toEqual([]);
      await p.screenshot({ path: `${process.env.GROWTH_SCREEN_DIR || "docs/qa/screens/"}${name}-${width}-${theme}.png`, fullPage: true });
    }
  await p.evaluate(() => { document.documentElement.dataset.theme = "light"; });
}
async function saveFile(p, name) {
  const [file] = await Promise.all([p.waitForEvent("download"), click(p, name)]);
  return readFile(await file.path(), "utf8");
}
try {
  const s = await session("packaging");
  await click(s, "Products");
  await click(s, "Edit detail of Corrugated cartons");
  await expect(s.getByRole("heading", { name: "Edit detail: Corrugated cartons" })).toBeFocused();
  await s.getByLabel("SKU", { exact: true }).fill("KRAFT-5");
  await s.getByLabel("Lead time in days").fill("7");
  await s.getByLabel("Stock status").selectOption("in_stock");
  await click(s, "Add attribute");
  await expect(s.getByLabel("Name 1")).toBeFocused();
  await s.getByLabel("Name 1").fill("Ply");
  await s.getByLabel("Value 1").fill("5");
  for (const [i, minimum, price] of [[1, 500, 42], [2, 1000, 40]]) {
    await click(s, "Add price tier");
    await s.getByLabel("Minimum quantity " + i).fill(String(minimum));
    await s.getByLabel("Unit price (₹) " + i).fill(String(price));
  }
  await click(s, "Add variant");
  await s.getByLabel("Label 1").fill("Printed");
  await s.getByLabel("Variant SKU 1").fill("KRAFT-5");
  await fits(s, "products-edit");
  await click(s, "Save detail");
  await says(s, "A variant needs its own SKU");
  await s.getByLabel("Variant SKU 1").fill("KRAFT-5-P");
  await click(s, "Save detail");
  await says(s, "Detail saved for Corrugated cartons");
  await says(s, "KRAFT-5");

  await click(s, "Import CSV");
  const csv = 'title,category,details,price,minimum,sku,stock\r\n"Mailer, small",Physical,"3 ply ""E"" flute",12,100,MAIL-1,In stock\r\n=HYPERLINK(1),Physical,Bad price,abc,1,,\r\nToo many,Physical,Over the plan,9,1,,\r\n';
  await s.getByLabel("CSV file").setInputFiles({ name: "products.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await says(s, "3 products found");
  await says(s, "Mailer, small");
  await fits(s, "products-import");
  await click(s, "Import 3 products");
  await says(s, "1 added, 0 updated, 2 not imported.");
  const list = await saveFile(s, "Download error list");
  expect(list).toContain("3,\"Price is a whole number of rupees, without commas\",'=HYPERLINK(1)");
  expect(list).toContain("4,Listing limit reached.");
  await click(s, "Close import");
  expect(await saveFile(s, "Export CSV")).toContain('"Mailer, small",Physical,"3 ply ""E"" flute",12,100,MAIL-1,,in_stock,');
  await click(s, "Archive Mailer, small");
  await says(s, "Product archived");
  await click(s, "Restore Mailer, small");
  await says(s, "Product restored");
  await fits(s, "products");

  const b = await session("buyer");
  await click(b, "Compare");
  await says(b, "No saved products");
  await b.getByLabel("City").fill("pune");
  await b.getByLabel("Sort by").selectOption("price");
  await b.getByRole("button", { name: "Search", exact: true }).click();
  await expect(b.getByRole("button", { name: "Save Mailer, small" })).toBeVisible();
  await expect(b.locator(".items li").first()).toContainText("Mailer, small");
  for (const name of ["Mailer, small", "Corrugated cartons"]) {
    await click(b, "Save " + name);
    await expect(b.getByRole("button", { name: "Saved: " + name })).toBeDisabled();
    await b.getByRole("checkbox", { name }).check();
  }
  await click(b, "Compare 2 selected");
  await expect(b.getByRole("heading", { name: "Side by side" })).toBeFocused();
  const table = b.getByRole("region", { name: "Product comparison" });
  await expect(table).toContainText("1,000 or more: ₹40");
  await expect(table).toContainText("Printed (KRAFT-5-P)");
  await fits(b, "compare");
  await b.setViewportSize({ width: 320, height: 900 });
  expect(await table.evaluate((el) => el.scrollWidth > el.clientWidth), "The table scrolls inside its container").toBe(true);
  await click(b, "Remove Mailer, small");
  await says(b, "Product removed from saved");
  await expect(table).toBeHidden();
  // The refused save above is an expected 409 in the browser log.
  expect(errors.filter((e) => !e.includes("409"))).toEqual([]);
  console.log("Catalog journey passed");
} finally {
  await browser.close();
}
