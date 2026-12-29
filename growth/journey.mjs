import { readFileSync } from "node:fs";
import { fixtureToken, fixtureOtp } from "../backend/growth/fixture-mail.js";
import { expect } from "@playwright/test";
import { launch } from "./browser.mjs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
const browser = await launch();
const suffix = randomBytes(3).toString("hex"),
  pass = process.env.DEMO_PASSWORD;
const url = process.env.GROWTH_URL || "http://127.0.0.1:4317";
if (!pass) throw Error("DEMO_PASSWORD required");
const errors = [],
  contexts = [];
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).last().click();
const fill = async (p, fields) => {
  for (const [key, value] of Object.entries(fields))
    await p.locator('[name="' + key + '"]').fill(String(value));
};
const wait = (p, t) =>
  expect(p.getByText(t, { exact: false }).first()).toBeVisible();
const shot = (p, name) =>
  p.screenshot({
    path: (process.env.GROWTH_SCREEN_DIR || "docs/qa/screens/") + name + ".png",
    fullPage: true,
  });
const row = (p, text) => p.locator("section").filter({ hasText: text }).last();
async function session(role, kind) {
  const p = await browser.newPage();
  contexts.push(p.context());
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto(url + "/app/");
  await click(p, kind ? "Join free" : "Sign in");
  if (kind) {
    await p.selectOption("[name=kind]", kind);
    await fill(p, {
      name: role + " " + suffix,
      city: "Pune",
      evidence: "Demo registry " + suffix,
    });
  }
  await fill(p, {
    email: role.replaceAll(" ", "") + (kind ? suffix : "") + "@example.test",
    password: pass,
  });
  if (["admin", "ads"].includes(role))
    await fill(p, {
      otp: ["admin", "ads"].includes(role)
        ? await fixtureOtp(role + "@example.test")
        : undefined,
    });
  await click(p, kind ? "Register" : "Sign in");
  await wait(p, kind ? "Check your email" : "Signed in");
  if (kind) {
    await fill(p, {
      token: await fixtureToken(
        role.replaceAll(" ", "") + suffix + "@example.test",
      ),
      password: pass,
    });
    await click(p, "Confirm email");
    await wait(p, "Email confirmed");
  }
  if (!kind)
    await p.context().tracing.start({ screenshots: true, snapshots: false });
  return p;
}
async function publish(p, type, title) {
  await click(p, "Storefront");
  await fill(p, { bio: "Industrial packaging in Pune" });
  await click(p, "Publish storefront");
  await p.selectOption("[name=category]", type);
  await fill(p, { title, details: "Factory packaging · per unit", price: 46 });
  await click(p, "Publish listing");
  await wait(p, title + " ·");
  await p.locator("summary", { hasText: "Edit listing" }).click();
  await p.locator("details [name=price]").fill("47");
  await click(p, "Save changes");
  await wait(p, "Listing updated");
  await p.locator("input[type=file]").first().setInputFiles({
    name: "box.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await wait(p, "Image saved");
  await click(p, "Dashboard");
  await p.getByRole("heading", { name: "Dashboard" }).waitFor();
  await click(p, "Storefront");
  await p.reload();
  await p.getByRole("heading", { name: "Publish a listing" }).waitFor();
  await click(p, "Requests");
  await p.goBack();
  await p.getByRole("heading", { name: "Publish a listing" }).waitFor();
}
try {
  const admin = await session("admin"),
    ads = await session("ads"),
    a = await session("Western Kraft", "supplier"),
    b = await session("Pune Tools", "buyer"),
    s = await session("Box Cloud", "supplier");
  await a.getByLabel(/^Add a document/).setInputFiles({ name: "registration.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\nsynthetic registration") });
  await wait(a, "Document added");
  await click(admin, "Review");
  await row(admin, "Western Kraft " + suffix).getByText("Documents of Western Kraft").click();
  const [paper] = await Promise.all([
    admin.waitForEvent("download"),
    row(admin, "Western Kraft " + suffix).getByRole("link", { name: /registration.pdf/ }).click(),
  ]);
  expect(readFileSync(await paper.path(), "utf8")).toContain("synthetic registration");
  for (const name of ["Western Kraft", "Pune Tools", "Box Cloud"]) {
    const card = row(admin, name + " " + suffix);
    await click(card, "Verify business");
    await wait(card, "verified");
  }
  for (const p of [a, b, s]) {
    await p.reload();
    await wait(p, "Requests");
  }
  const title = "Shipping cartons " + suffix,
    app = "Carton planner " + suffix;
  await publish(a, "Physical", title);
  await publish(s, "SaaS", app);
  await click(a, "Membership");
  for (const [choice, confirm, plan] of [
    ["Choose Growth", "Confirm ₹1,499", "Growth"],
    ["Choose Professional", /^Confirm ₹/, "Professional"],
  ]) {
    await click(a, choice);
    await a.getByRole("dialog").getByRole("button", { name: confirm }).click();
    await wait(a, plan + " plan");
  }
  // A cancellation keeps the paid time, and one click takes it back.
  await click(a, "Cancel subscription");
  await a.getByRole("dialog", { name: "Return to Free" }).getByRole("button", { name: "Confirm" }).click();
  await wait(a, "You cancelled.");
  await click(a, "Keep my Professional plan");
  await a.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect(a.getByRole("button", { name: "Keep my Professional plan" })).toHaveCount(0);
  const campaign = async (p) => {
    await click(p, "Advertising");
    await p.locator(".ad-list > li").filter({ hasText: title }).getByRole("button", { name: /^Open campaign/ }).click();
    return p.locator("section[aria-labelledby=ad-title]");
  };
  await click(a, "Advertising");
  await a.getByText("Request a campaign", { exact: true }).click();
  await fill(a, { objective: "Launch", audience: "Pune", budget: 3000, days: 7 });
  await click(a, "Request campaign");
  await wait(a, "Campaign requested");
  let ad = await campaign(ads);
  await fill(ad, { proposal: "Featured placement for one week" });
  await click(ad, "Send proposal");
  await wait(ad, "Waiting for the customer");
  ad = await campaign(a);
  await click(ad, "Approve proposal");
  await wait(ad, "Approved, not started");
  ad = await campaign(ads);
  await click(ad, "Start campaign");
  await wait(ad, "Running");
  await click(b, "Discover");
  let target;
  for (const [item, label, p] of [
    [title, "Send inquiry", a],
    [app, "Request demo", s],
  ]) {
    const card = row(b, item);
    await card.getByText(label).click();
    await fill(card, { note: "Please confirm delivery dates" });
    await card.locator("[name=consent]").check();
    await click(card, "Send");
    await wait(card, "Inquiry sent");
    if (p === a) {
      target = await a.evaluate(
        async () => (await (await fetch("/v1/state")).json()).leads[0].id,
      );
      const foreign = await s.evaluate(async (target) => {
        const headers = {
          "Content-Type": "application/json",
          "X-Workspace": "growth",
        };
        const response = await fetch("/v1/qualify", {
          method: "POST",
          headers,
          body: JSON.stringify({ id: target }),
        });
        return response.status;
      }, target);
      expect(foreign).toBe(403);
    }
    await p.reload();
    await p.getByRole("button", { name: /^Notifications \(/ }).click();
    await click(p, "Mark all read");
    await wait(p, "Marked as read");
    await click(p, "Leads");
    await click(row(p, item), "Qualify lead");
    await row(p, item).locator("[name=body]").fill("Thanks, we will reply today");
    await click(row(p, item), "Send message");
    await wait(p, "Message sent");
    await wait(row(p, item), "Qualified");
  }
  ad = await campaign(ads);
  await fill(ad, { spend: 1200 });
  await click(ad, "Complete campaign");
  await wait(ad, "marked 1 as qualified");
  await wait(ad, "Final spend");
  await expect(ad.getByText("₹1,200").first()).toBeVisible();
  await shot(ads, "campaign");
  await click(b, "Requests");
  const rfq = "500 cartons delivered to Pune " + suffix;
  await click(b, "New request");
  await b.getByLabel("What do you need?").fill(rfq);
  await b.getByLabel("Quantity", { exact: true }).fill("500");
  await click(b, "Send request");
  await wait(b, "Request shared with verified suppliers");
  for (const [p, total] of [
    [a, 23000],
    [s, 24500],
  ]) {
    await click(p, "Requests");
    await click(p, "All open requests");
    await click(p, "Open " + rfq);
    await p.getByLabel("Total with freight").fill(String(total));
    await p.getByLabel("Payment and delivery terms").fill("Delivery within 10 days");
    await click(p, "Send quotation");
    await wait(p, "Quotation sent");
  }
  await click(b, "Requests");
  await click(b, "Open " + rfq);
  await expect(b.getByRole("button", { name: /^Accept quotation from / })).toHaveCount(2);
  await shot(b, "comparison");
  await b.getByRole("button", { name: "Accept quotation from Western Kraft " + suffix }).click();
  await wait(b, "Order placed");
  await click(b, "Orders");
  await wait(b, rfq);
  await click(admin, "Audit");
  await wait(admin, "denied #" + target);
  await click(admin, "Discover");
  await row(admin, app).getByText("Hide this listing").click();
  await fill(row(admin, app), { reason: "Synthetic moderation" });
  await click(row(admin, app), "Hide listing");
  await wait(admin, "Listing hidden");
  await click(admin, "Audit");
  await wait(admin, "listing_hidden");
  for (const role of ["sales", "procurement", "owner", "buyer"]) {
    const p = await session(role);
    await click(p, "Requests");
    await expect(p.getByRole("button", { name: "Review" })).toHaveCount(0);
    await p.getByRole("button", { name: /account menu/ }).click();
    await click(p, "Sign out");
    await wait(p, "Signed out");
  }
  expect(errors).toEqual([]);
  console.log(
    "Browser passed: verification, physical, SaaS, inquiry, CRM, quotes, PO, membership, managed campaign, moderation and audit",
  );
} finally {
  for (const [i, c] of contexts.entries())
    await c.tracing
      .stop({ path: tmpdir() + "/growth-" + suffix + "-" + i + ".zip" })
      .catch(() => {});
  await browser.close();
}
