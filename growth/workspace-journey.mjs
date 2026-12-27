// Acceptance tests for the gaps in docs/journeys/GAPS.md, and for membership, notices and first steps.
import { expect } from "@playwright/test";
import { launch } from "./browser.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { actor, admin, one } from "../backend/growth/client-fixture.js";
const url = process.env.GROWTH_URL;
const browser = await launch();
const errors = [];
// A signed-in browser for a synthetic member. Sign-in itself is covered below and in the other journeys.
async function open(member, hash = "#/dashboard") {
  const context = await browser.newContext();
  if (member) {
    const token = randomBytes(32).toString("hex");
    await one("insert into sessions(digest,member) values($1,$2)", createHash("sha256").update(token).digest("hex"), member.id);
    await context.addCookies([{ name: "cu", value: token, url }]);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "/app/" + hash);
  return page;
}
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const nav = async (page, name) => {
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: new RegExp("^" + name + "( \\(\\d+\\))?$") }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};
const status = (page) => page.locator("main > [role=status]");
const alert = (page) => page.locator("main > [role=alert]");
const listing = async (org, title, visible = true) =>
  (await one("insert into listings(org,title,category,details,price,minimum,visible) values($1,$2,'Physical','Synthetic',100,1,$3) returning id", org, title, visible)).id;
const count = async (sql, ...args) => (await one("select count(*)::int n from " + sql, ...args)).n;
const step = async (name, work) => {
  try {
    await work();
    console.log("PASS", name);
  } catch (e) {
    console.error("FAIL", name, e.message);
    process.exitCode = 1;
  }
};
const signIn = async (page, email) => {
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(process.env.DEMO_PASSWORD);
  await button(page.locator("main form"), "Sign in").click();
};
try {
  await step("G-02 a stage starts from the lead", async () => {
    const seller = await actor("supplier"), buyer = await actor("buyer"), id = await listing(seller.org, "Crates");
    const lead = await buyer.api("lead", { listing: id, note: "Please call", consent: true });
    const page = await open(seller, "#/leads");
    await page.getByRole("link", { name: "Open deal" }).click();
    await button(page.getByRole("dialog"), "Move to…").click();
    await page.getByRole("radio", { name: "Contacted" }).check();
    await button(page, "Move deal").click();
    await expect(page.getByText(/moved to Contacted/)).toBeVisible();
    await page.goto(url + "/app/#/leads");
    await page.reload();
    await expect(page.locator(".deal-line")).toContainText("Contacted");
    expect(await count("deal_activity a join deals d on d.id=a.deal where d.lead=$1 and a.kind='stage'", lead.id)).toBe(1);
  });
  await step("G-12 a visitor joins from a listing, and a protected link opens after sign-in", async () => {
    const page = await open(null, "#/discover");
    await expect(page.locator(".offer").first()).toBeVisible();
    const offers = await page.locator(".offer").count();
    await expect(button(page, "Join to send an inquiry")).toHaveCount(offers);
    await button(page, "Join to send an inquiry").first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Register" })).toBeVisible();
    // G-26: no type is chosen for the visitor.
    await expect(page.getByLabel(/^Business type/)).toHaveValue("");
    await page.goto(url + "/app/#/campaigns");
    await expect(status(page)).toHaveText("Sign in to open Advertising.");
    await signIn(page, "owner@example.test");
    await expect(page.getByRole("heading", { level: 1, name: "Advertising" })).toBeVisible();
    await page.goto(url + "/app/#/compare");
    await expect(status(page)).toHaveText(/^Compare is not part of your account/);
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  });
  await step("G-26 the plan from the pricing page waits for approval", async () => {
    const page = await open(null, "");
    await page.goto(url + "/pricing/");
    await page.getByRole("link", { name: "Join free, then choose Professional" }).click();
    await expect(page.getByText("You chose the Professional plan.")).toBeVisible();
    await page.goto(url + "/app/#/sign-in");
    await signIn(page, "packaging@example.test");
    await expect(status(page)).toHaveText("Signed in");
    await nav(page, "Dashboard");
    await button(page, "See the Professional plan").click();
    await expect(page.getByRole("dialog", { name: "Change to Professional" })).toContainText("Due now₹3,999");
  });
  await step("G-34 sales staff learn that the storefront is not published", async () => {
    const seller = await actor("supplier"), sales = await actor("supplier", "sales", seller.org);
    await one("update organizations set bio=null where id=$1", seller.org);
    const page = await open(sales, "#/storefront");
    await expect(page.getByText("The owner of your business must publish the storefront first.")).toBeVisible();
  });
  await step("G-35 an ended session asks for sign-in and returns to the page", async () => {
    const page = await open(null, "#/orders");
    await signIn(page, "owner@example.test");
    await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
    // The heading shows before the account data. The session must be in use before it ends.
    await expect(button(page.getByRole("navigation", { name: "Workspace" }), "Leads")).toBeVisible();
    await one("delete from sessions s using members m where m.id=s.member and m.email='owner@example.test'");
    await button(page.getByRole("navigation", { name: "Workspace" }), "Leads").click();
    await expect(status(page)).toHaveText("Your session ended. Sign in to return to Leads.");
    await signIn(page, "owner@example.test");
    await expect(page.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
    // The same when a command finds the ended session.
    await nav(page, "Storefront");
    await expect(button(page, "Publish storefront")).toBeVisible();
    await one("delete from sessions s using members m where m.id=s.member and m.email='owner@example.test'");
    await button(page, "Publish storefront").click();
    await expect(status(page)).toHaveText("Your session ended. Sign in to return to Storefront.");
    await expect(alert(page)).toHaveCount(0);
  });
  await step("G-40 a storefront without offers still shows the supplier", async () => {
    const seller = await actor("supplier");
    const { name } = await one("select name from organizations where id=$1", seller.org);
    const page = await open(null, "#/discover?store=" + seller.org);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText(name + " has no offers in the marketplace now.")).toBeVisible();
    await page.goto(url + "/app/#/discover?store=999999");
    await expect(page.getByRole("heading", { level: 1, name: "Supplier not available" })).toBeVisible();
  });
  await step("G-42 a conflict loads the record again and keeps the typed text", async () => {
    const seller = await actor("supplier"), page = await open(seller, "#/storefront");
    await page.locator("[name=bio]").fill("My new text");
    await one("update organizations set bio='Text from a colleague',store_version=store_version+1 where id=$1", seller.org);
    await button(page, "Publish storefront").click();
    await expect(alert(page)).toContainText("The page now shows the latest version.");
    await expect(page.locator("[name=bio]")).toHaveValue("My new text");
    await button(page, "Publish storefront").click();
    await expect(status(page)).toHaveText("Saved");
    expect((await one("select bio from organizations where id=$1", seller.org)).bio).toBe("My new text");
  });
  await step("G-43 the listing knows about an old inquiry", async () => {
    const seller = await actor("supplier"), buyer = await actor("buyer"), first = await listing(seller.org, "Old " + randomUUID());
    await buyer.api("lead", { listing: first, note: "First", consent: true });
    for (let i = 0; i < 26; i++)
      await one("insert into leads(buyer,listing,note,contact,consent_at) values($1,$2,'More',$3,now())", buyer.org, await listing(seller.org, "Hidden " + i, false), buyer.id);
    const page = await open(buyer, "#/discover?store=" + seller.org);
    await expect(page.locator(".offer")).toHaveCount(1);
    await expect(page.locator(".offer")).toContainText("Inquiry sent");
    await expect(page.getByText("Send inquiry", { exact: true })).toHaveCount(0);
  });
  await step("G-45 sales staff are told to ask the owner", async () => {
    const seller = await actor("supplier"), sales = await actor("supplier", "sales", seller.org);
    for (const title of ["One", "Two"]) await listing(seller.org, title);
    for (const [who, text] of [[sales, "Listing limit reached. Ask the owner of your business for a larger plan."], [seller, "Listing limit reached. Upgrade in Membership."]]) {
      const page = await open(who, "#/storefront");
      const form = page.locator("form").filter({ has: button(page, "Publish listing") });
      await form.locator("[name=title]").fill("Three");
      await form.locator("[name=details]").fill("Synthetic");
      await form.locator("[name=price]").fill("10");
      await button(form, "Publish listing").click();
      await expect(alert(page)).toHaveText(text);
    }
  });
  await step("a repeat after a lost answer adds nothing", async () => {
    const seller = await actor("supplier");
    const lose = (page, action) => page.route("**/v1/" + action, async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
    const page = await open(seller, "#/contacts");
    await lose(page, "crm_save_contact");
    await button(page, "Add contact").first().click();
    const box = page.getByRole("dialog", { name: "Add a contact" });
    await box.getByLabel("Name").fill("Asha Rao");
    await button(box, "Save contact").click();
    await expect(box.getByRole("alert")).toContainText("Connection interrupted");
    await button(box, "Save contact").click();
    await expect(page.getByText(/Asha Rao saved/)).toBeVisible();
    expect(await count("contacts where org=$1", seller.org)).toBe(1);
    await nav(page, "Help");
    await lose(page, "ticket_open");
    await page.getByLabel("Subject").fill("Invoice");
    await page.getByLabel("What happened?").fill("I need a copy");
    await button(page, "Send").click();
    await expect(alert(page)).toContainText("Connection interrupted");
    await button(page, "Send").click();
    await expect(status(page)).toHaveText("Ticket sent");
    expect(await count("tickets where org=$1", seller.org)).toBe(1);
    // The same text again is a new wish, not a repeat.
    await page.getByLabel("Subject").fill("Invoice");
    await page.getByLabel("What happened?").fill("I need a copy");
    await button(page, "Send").click();
    await expect.poll(() => count("tickets where org=$1", seller.org)).toBe(2);
  });
  await step("notices, guidance, first steps and use counts", async () => {
    const seller = await actor("supplier"), sales = await actor("supplier", "sales", seller.org);
    await one("insert into notifications(org,kind,subject,page) values($1,'guidance','Try a campaign: Promote a listing','Campaigns')", seller.org);
    const page = await open(seller);
    const setup = page.locator(".setup");
    await expect(setup).toContainText("3 of 4 done");
    await button(setup, "Start: Publish your first listing").click();
    await expect(page.getByRole("heading", { level: 1, name: "Storefront" })).toBeVisible();
    await nav(page, "Dashboard");
    await button(page, "Hide this list").click();
    await expect(setup).toHaveCount(0);
    await button(page, "Show the first steps again").click();
    await expect(setup).toBeVisible();
    await nav(page, "Notifications");
    await expect(page.getByTestId("notification").filter({ hasText: "Try a campaign" }).getByRole("heading")).toHaveText("Guidance · Unread");
    const guidance = page.getByRole("switch", { name: "Send guidance to my business" });
    await expect(guidance).toBeChecked();
    await guidance.click();
    await expect(status(page)).toHaveText("Guidance is off");
    await expect(guidance).not.toBeChecked();
    expect((await one("select guidance from engage_preferences where org=$1", seller.org)).guidance).toBe(false);
    await button(page.getByTestId("notification").filter({ hasText: "Try a campaign" }), "Open").click();
    await expect(page.getByRole("heading", { level: 1, name: "Advertising" })).toBeVisible();
    // A page count is sent in the background. A new address would stop it.
    await expect.poll(() => count("product_events where org=$1 and name='page_viewed' and props->>'page'='Campaigns'", seller.org)).toBe(1);
    await page.goto(url + "/app/#/discover?q=crate");
    await expect.poll(() => count("product_events where org=$1 and source='client' and name='marketplace_searched'", seller.org)).toBe(1);
    expect(await count("product_events where org=$1 and source='client' and name='notification_opened'", seller.org)).toBe(1);
    const { pages } = await one("select array_agg(distinct props->>'page') pages from product_events where org=$1 and name='page_viewed'", seller.org);
    expect(pages.sort()).toEqual(["Campaigns", "Dashboard", "Discover", "Notifications", "Storefront"]);
    const other = await open(sales, "#/notifications");
    await expect(other.getByText("Guidance is off. The owner of your business can change this.")).toBeVisible();
  });
  await step("membership shows the exact change first", async () => {
    const seller = await actor("supplier"), page = await open(seller, "#/membership");
    const dialog = page.getByRole("dialog"), confirm = (name) => button(dialog, name).click();
    await expect(page.getByText("Simulator active.")).toBeVisible();
    for (const plan of ["Starter", "Enterprise"]) await expect(button(page, "Ask us about " + plan)).toBeVisible();
    await button(page, "Start the free trial").click();
    await expect(page.getByRole("heading", { name: "Growth trial" })).toBeVisible();
    await expect(page.getByText(/^Free trial until .* There is no charge/)).toBeVisible();
    await page.getByRole("radio", { name: "Annual" }).check();
    await button(page, "Choose Growth").click();
    await expect(dialog).toContainText("Due now₹17,988");
    await expect(dialog).toContainText("Your free trial ends when the paid plan starts.");
    await button(dialog, "Not now").click();
    expect(await count("payments where org=$1", seller.org)).toBe(0);
    await page.getByRole("radio", { name: "Monthly" }).check();
    await button(page, "Choose Growth").click();
    await confirm("Confirm ₹1,499");
    await expect(status(page)).toHaveText("Plan started");
    await expect(page.getByText("0 of 20")).toBeVisible();
    // The amount follows the unused time. A changed amount is refused and shown again.
    await button(page, "Choose Professional").click();
    await expect(dialog).toContainText("is already taken off");
    await one("update organizations set ends=ends-interval '10 days',period_start=period_start-interval '10 days',anchor=anchor-interval '10 days' where id=$1", seller.org);
    await dialog.getByRole("button", { name: /^Confirm ₹/ }).click();
    await expect(dialog.getByRole("alert")).toHaveText("The amount changed. Check it again.");
    await expect(dialog).not.toContainText("Due now₹2,500");
    await dialog.getByRole("button", { name: /^Confirm ₹/ }).click();
    await expect(status(page)).toHaveText("Plan changed");
    // A lower plan waits, and one click takes it back.
    await button(page, "Choose Growth").click();
    await expect(dialog).toContainText("Due now₹0");
    await expect(dialog).toContainText("You keep Professional with everything in it.");
    await confirm("Confirm");
    await expect(page.getByText(/you change to Growth for ₹1,499 a month/)).toBeVisible();
    await button(page, "Keep my Professional plan").click();
    await confirm("Confirm");
    await expect(status(page)).toHaveText("Your plan continues");
    await expect(button(page, "Keep my Professional plan")).toHaveCount(0);
    // A late payment gives the grace period, and a renewal clears it.
    await one("update organizations set ends=now()-interval '1 hour' where id=$1", seller.org);
    await button(page, "Simulate a failed renewal").click();
    await expect(page.getByText(/^Payment is late/)).toBeVisible();
    await button(page, "Choose Growth").click();
    await expect(dialog).toContainText("Pay the late renewal before you change the plan.");
    await page.keyboard.press("Escape");
    await button(page, "Simulate a paid renewal").click();
    await expect(page.getByText(/^Payment is late/)).toHaveCount(0);
    await button(page, "Simulate a refund").click();
    await confirm("Refund ₹3,999");
    await expect(page.getByRole("heading", { name: "Free plan" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Test payments" })).toContainText("−₹3,999");
    await button(page, "Ask us about Enterprise").click();
    await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
  });
  await step("an agreed contract and extra seats show in plain words", async () => {
    const seller = await actor("supplier"), staff = (await one("select id,org from members where email='admin@example.test'"));
    await one("update organizations set plan='Enterprise',cycle='annual',period_start=now(),ends=now()+interval '1 year' where id=$1", seller.org);
    await one("insert into plan_grants(org,kind,amount,ends,reason,actor) values($1,'seats',5,now()+interval '30 days','Pilot',$2)", seller.org, staff.id);
    const page = await open(seller, "#/membership");
    await expect(page.getByRole("heading", { name: "Enterprise plan" })).toBeVisible();
    await expect(page.getByText("1 of 55")).toBeVisible();
    await expect(page.getByText(/^5 extra until/)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Choose|^Cancel subscription/ })).toHaveCount(0);
  });
  await step("no script errors", async () => expect(errors).toEqual([]));
} finally {
  await browser.close();
  await admin.end();
}
