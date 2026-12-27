// Browser check of Procurement, Inbox and Preferences for both sides. Run through growth/stack.sh.
import { expect } from "@playwright/test";
import { launch } from "./browser.mjs";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const url = process.env.GROWTH_URL, pass = process.env.DEMO_PASSWORD;
if (!url || !pass) throw Error("Run this through growth/stack.sh");
const browser = await launch(), errors = [];
const click = (p, name) => p.getByRole("button", { name, exact: true }).last().click();
const says = (p, text) => expect(p.getByText(text, { exact: false }).first()).toBeVisible();
const heading = (p, name) => p.getByRole("heading", { name, exact: true });
async function session(name) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(6000);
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
// Each page fits at both widths and has no accessibility violation in either theme.
async function fits(p, name) {
  for (const width of [320, 1440])
    for (const theme of ["light", "dark"]) {
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      expect(await p.evaluate(() => document.documentElement.scrollWidth), `${name} at ${width}`).toBeLessThanOrEqual(width);
      await p.evaluate(axe);
      const issues = await p.evaluate(async () => (await window.axe.run(document.querySelector("main"), { resultTypes: ["violations"] })).violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " " + (n.any[0]?.message ?? "")).join(" | ")));
      expect(issues, `${name} at ${width}, ${theme}`).toEqual([]);
      await p.screenshot({ path: `${process.env.GROWTH_SCREEN_DIR || "docs/qa/screens/"}${name}-${width}-${theme}.png`, fullPage: true });
    }
  await p.evaluate(() => { document.documentElement.dataset.theme = "light"; });
}
try {
  const b = await session("buyer"), s = await session("packaging");
  // A product that the buyer opens is listed under Recently viewed.
  await click(b, "Discover");
  const card = b.locator(".offer").first(), product = await card.getByRole("heading").textContent();
  await card.locator("summary", { hasText: "Details" }).click();
  await expect(card.locator("details").first()).toContainText(/more details|SKU|Lead time|or more/);
  await click(b, "Requests");
  await click(b, "Recently viewed");
  await expect(b.getByRole("button", { name: "Request a quotation for " + product })).toBeVisible();
  await click(b, "New request");
  await expect(heading(b, "New request")).toBeFocused();
  await b.getByLabel("What do you need?").fill("Corrugated cartons for export");
  await b.getByLabel("Quantity", { exact: true }).fill("600");
  await b.getByLabel("Category").selectOption("Physical");
  await b.getByLabel("Delivery city").fill("Pune");
  await click(b, "Add specification");
  await expect(b.getByLabel("Name 1")).toBeFocused();
  await b.getByLabel("Name 1").fill("Ply");
  await b.getByLabel("Value 1").fill("5");
  await b.getByLabel("Notes (optional)").fill("Stack height is 2 metres.");
  await fits(b, "procurement-form");
  await click(b, "Send request");
  await says(b, "Request shared with verified suppliers");
  await click(b, "Open Corrugated cartons for export");
  await expect(heading(b, "Corrugated cartons for export")).toBeFocused();
  await says(b, "Product name matches");
  const invite = b.getByRole("button", { name: /^Invite / }).first();
  await invite.click();
  await says(b, "No answer yet");
  await fits(b, "procurement-request");

  // The supplier asks first. The question opens a conversation, and the quotation form is reachable from the request.
  await click(s, "Requests");
  await says(s, "You are invited");
  await fits(s, "supplier-requests");
  await click(s, "Open Corrugated cartons for export");
  await click(s, "Ask the buyer");
  await s.getByLabel("Your message").fill("Do you accept 5 ply kraft?");
  await click(s, "Send message");
  await says(s, "Message sent");
  await s.getByLabel("Total with freight").fill("25200");
  await s.getByLabel("Freight in the total").fill("1200");
  await s.getByLabel("Lead time in days").fill("7");
  await s.getByLabel("Minimum order").fill("500");
  await s.getByLabel("Payment and delivery terms").fill("50% advance, rest on delivery");
  await click(s, "Send quotation");
  await says(s, "Quotation sent");
  await click(s, "Back");
  await expect(s.getByRole("button", { name: "Open your quotation for Corrugated cartons for export" })).toBeVisible();

  await click(b, "Inbox");
  await b.locator(".threads button").first().click();
  await expect(heading(b, "Corrugated cartons for export")).toBeFocused();
  await says(b, "Do you accept 5 ply kraft?");
  await b.getByLabel("Attach files").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
  await says(b, "Use a PDF, PNG, JPEG or WebP file");
  const pdf = Buffer.from("%PDF-1.7\nsynthetic drawing");
  await b.getByLabel("Attach files").setInputFiles({ name: "Drawing.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(b.getByRole("button", { name: "Remove Drawing.pdf" })).toBeVisible();
  await b.getByRole("textbox", { name: "Message", exact: true }).fill("Yes. The drawing is attached.");
  await b.getByRole("textbox", { name: "Message", exact: true }).press("Control+Enter");
  await expect(b.getByRole("log")).toContainText("Yes. The drawing is attached.");
  await expect(b.getByRole("textbox", { name: "Message", exact: true })).toBeFocused();
  await fits(b, "inbox-buyer");
  // One pane on a phone. Back returns the focus to the same conversation.
  await b.setViewportSize({ width: 320, height: 900 });
  await expect(b.locator(".inbox .list")).toBeHidden();
  await click(b, "Back to conversations");
  await expect(b.locator(".threads button").first()).toBeFocused();
  await expect(b.locator(".inbox .pane")).toBeHidden();
  await fits(b, "inbox-list");

  await click(s, "Inbox");
  await s.locator(".threads button").first().click();
  const [file] = await Promise.all([s.waitForEvent("download"), s.getByRole("link", { name: /Drawing.pdf/ }).click()]);
  expect(await readFile(await file.path())).toEqual(pdf);
  await s.getByRole("button", { name: /^Open quotation / }).click();
  await expect(heading(s, "Corrugated cartons for export")).toBeFocused();
  await fits(s, "supplier-request");

  await click(b, "Requests");
  await click(b, "Open Corrugated cartons for export");
  await click(b, "Edit request");
  await b.getByLabel("Quantity", { exact: true }).fill("700");
  await click(b, "Save request");
  await says(b, "Waiting for the supplier to confirm your changed request");
  await click(s, "Back");
  await s.getByRole("button", { name: /^Open quotation / }).click();
  await click(s, "Confirm my quotation");
  await says(s, "Quotation confirmed");
  await click(b, "Back");
  await click(b, "Open Corrugated cartons for export");
  const table = b.getByRole("region", { name: "Quotation comparison" });
  await expect(table).toContainText("₹36");
  await fits(b, "procurement-comparison");
  b.on("dialog", (d) => d.accept());
  await b.getByRole("button", { name: /^Accept quotation from / }).click();
  await says(b, "Order placed");
  await b.getByRole("button", { name: /^Track order / }).click();
  await says(b, "does not hold or move money");

  await click(s, "Back");
  await s.getByRole("button", { name: /^Open order / }).click();
  for (const [step, message] of [["Confirm order", "Order confirmed"], ["Mark as dispatched", "Order marked as dispatched"]]) {
    await click(s, step);
    await says(s, message);
  }
  await fits(s, "supplier-order");
  await click(b, "Back");
  await b.getByRole("button", { name: /^Track order / }).click();
  await click(b, "Confirm delivery");
  await says(b, "Delivery confirmed");
  await b.getByLabel(/^Comment/).fill("On time.");
  await click(b, "Save rating");
  await says(b, "5 of 5: On time.");
  await fits(b, "procurement-order");
  await click(s, "Orders");
  await click(s, "Track order 1");
  await says(s, "5 of 5: On time.");
  await click(b, "Open conversation");
  await expect(heading(b, "Corrugated cartons for export")).toBeFocused();

  await click(b, "Preferences");
  await expect(b.getByLabel(/^Orders/)).toBeDisabled();
  await b.getByLabel("Tips and reminders").uncheck();
  await click(b, "Save preferences");
  await says(b, "Preferences saved");
  await b.reload();
  await expect(b.getByLabel("Tips and reminders")).not.toBeChecked();
  await fits(b, "preferences");

  // Polling runs while the tab is visible and stops when the tab is hidden.
  await b.clock.install();
  await click(b, "Inbox");
  await says(b, "Conversations");
  let polls = 0;
  b.on("request", (r) => { if (r.url().endsWith("/v1/inbox")) polls++; });
  await b.clock.runFor(20500);
  await expect.poll(() => polls).toBe(1);
  await b.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await b.clock.runFor(60000);
  expect(polls).toBe(1);
  await b.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: false }); document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(() => polls).toBe(2);
  // The refused text file is an expected 400 in the browser log.
  expect(errors.filter((e) => !e.includes("400"))).toEqual([]);
  console.log("Procurement and inbox journey passed");
} finally {
  await browser.close();
}
