// Independent QA: whole journeys that cross module borders, both sides in the real interface.
// Run through growth/stack.sh. A `todo` step holds an open defect of docs/qa/QA_DEFECT_REGISTER.md. It never fails the suite.
import { expect } from "@playwright/test";
import { engine, launch } from "./browser.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { actor, admin, one } from "../backend/growth/client-fixture.js";
import { fixtureToken } from "../backend/growth/fixture-mail.js";
const url = process.env.GROWTH_URL, password = process.env.DEMO_PASSWORD, browser = await launch(), errors = [];
const tag = () => randomBytes(3).toString("hex");
let passed = 0, open_ = 0;
const pages = [];
async function visitor(hash = "#/discover", path = "/app/" + hash) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
  pages.push(context);
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + path);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  return page;
}
async function signedIn(member, hash = "#/dashboard") {
  const page = await visitor("#/discover");
  await enter(page, member);
  await page.goto(url + "/app/" + hash);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  return page;
}
async function enter(page, member) {
  const token = randomBytes(32).toString("hex");
  await one("insert into sessions(digest,member) values($1,$2)", createHash("sha256").update(token).digest("hex"), member.id);
  await page.context().addCookies([{ name: "cu", value: token, url }]);
}
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const nav = async (page, name) => {
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: new RegExp("^" + name + "( \\(\\d+\\))?$") }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};
const status = (page) => page.locator("main > [role=status]"), alert = (page) => page.locator("main > [role=alert]");
const fill = async (scope, values) => { for (const [name, value] of Object.entries(values)) await scope.locator(`[name="${name}"]`).fill(String(value)); };
const formOf = (scope, name) => scope.locator("form").filter({ has: (scope.page?.() ?? scope).getByRole("button", { name, exact: true }) }).first();
const count = async (sql, ...args) => (await one("select count(*)::int n from " + sql, ...args)).n;
const listing = async (org, title, category = "Physical") => (await one("insert into listings(org,title,category,details,price,minimum) values($1,$2,$3,'Synthetic',100,1) returning id", org, title, category)).id;
const signIn = async (page, email) => {
  await fill(page, { email, password });
  await button(page.locator("main form"), "Sign in").click();
};
async function clean() { while (pages.length) await pages.pop().close(); }
async function step(name, work) {
  const start = Date.now();
  try {
    await work();
    passed++;
    console.log("PASS", name, ((Date.now() - start) / 1000).toFixed(1) + " s");
  } catch (e) {
    console.error("FAIL", name, e.message);
    process.exitCode = 1;
  } finally {
    await clean();
  }
}
// The wanted behaviour of an open defect. Turn it into a step with the fix.
async function todo(name, work) {
  try {
    await work();
    console.log("FIXED", name, "- change todo to step");
  } catch (e) {
    open_++;
    // The reason shows that the step still fails on the defect and not on something else.
    // eslint-disable-next-line no-control-regex
    console.log("TODO", name, "|", e.message.replace(/\u001b\[\d+m/g, "").split("\n").filter(Boolean).slice(0, 5).join(" ").slice(0, 220));
  } finally {
    await clean();
  }
}
const request = async () => {
  const seller = await actor("supplier"), buyer = await actor("buyer"), title = "Cartons " + tag();
  const { id } = await buyer.api("rfq", { title, qty: 5 }), quote = (await seller.api("quote", { request: id, total: 100, terms: "On delivery", days: 5 })).id;
  return { seller, buyer, id, quote, title };
};
const order = async () => {
  const r = await request();
  return { ...r, order: (await r.buyer.api("accept", { id: r.quote, revision: 1 })).id };
};
try {
  // Messages would wait during the night in India.
  await one("update engage_settings set value=0 where key in ('quiet_from','quiet_to')");
  await step("journeys 16, 1 and 9: website, price, registration, correction, first steps, inquiry, qualified lead", async () => {
    const name = "Quality Boxes " + tag(), email = tag() + "@example.test", product = "Tray " + tag();
    const s = await visitor("", "/");
    await s.getByRole("link", { name: "Pricing", exact: true }).first().click();
    await s.getByRole("link", { name: "Join free, then choose Growth" }).click();
    await expect(s.getByText("You chose the Growth plan.")).toBeVisible();
    await s.getByLabel(/^Business type/).selectOption("supplier");
    await fill(s, { name, city: "Nashik", evidence: "Synthetic 1", email, password });
    await button(s, "Register").click();
    await expect(status(s)).toHaveText("Check your email. If you already have an account, the message says so.");
    await fill(s, { token: "0".repeat(64) });
    await button(s, "Confirm email").click();
    await expect(alert(s)).toBeVisible();
    await fill(s, { token: await fixtureToken(email) });
    await button(s, "Confirm email").click();
    await expect(status(s)).toHaveText("Email confirmed");
    const platform = (await one("select org from members where email='admin@example.test'")).org;
    const v = await signedIn(await actor("platform", "verifier", platform), "#/accounts");
    const find = async () => { await v.getByLabel("Business name").fill(name); await button(v, "Search").click(); await button(v, "Open " + name).click(); };
    await find();
    await v.getByLabel("Reason for return").fill("The registry number has a typing error");
    await button(v, "Return for correction").click();
    await expect(status(v)).toHaveText("Returned for correction");
    await s.reload();
    await expect(s.getByText("The registry number has a typing error")).toBeVisible();
    await fill(s, { evidence: "Synthetic 2" });
    await button(s, "Submit for review").click();
    await expect(s.getByRole("heading", { name: "Registration needs an update" })).toHaveCount(0);
    await button(v, "Back to accounts").click();
    await button(v, "Open " + name).click();
    await expect(v.getByText("Registry reference: Synthetic 2")).toBeVisible();
    await button(v, "Verify business").click();
    await expect(status(v)).toHaveText("Business verified");
    // The first steps follow the records until all are done.
    await s.reload();
    await nav(s, "Dashboard");
    await expect(s.getByRole("heading", { name: "You asked for the Growth plan" })).toBeVisible();
    await expect(s.locator(".setup")).toContainText("2 of 4 done");
    await button(s, "Start: Publish your storefront").click();
    await fill(s, { bio: "Moulded trays from Nashik" });
    await button(s, "Publish storefront").click();
    const form = formOf(s, "Publish listing");
    await fill(form, { title: product, details: "Moulded fibre", price: 12 });
    await button(form, "Publish listing").click();
    await expect(s.getByText(product + " ·")).toBeVisible();
    await nav(s, "Dashboard");
    await expect(s.getByRole("heading", { name: "Answer a buyer's request" })).toBeVisible();
    await expect(s.locator(".setup")).toHaveCount(0);
    const b = await signedIn(await actor("buyer"), "#/discover?q=" + encodeURIComponent(product));
    await expect(b.locator(".offer")).toHaveCount(1);
    await b.getByText("Send inquiry", { exact: true }).click();
    await fill(b, { note: "Do you deliver to Pune?" });
    await button(b, "Send").click();
    expect(await count("leads d join listings l on l.id=d.listing where l.title=$1", product), "Consent is required").toBe(0);
    await b.locator("[name=consent]").check();
    await button(b, "Send").click();
    await expect(b.getByText("Inquiry sent.")).toBeVisible();
    await nav(s, "Leads");
    await button(s, "Qualify lead").click();
    await expect(status(s)).toHaveText("Lead qualified");
    await nav(s, "Dashboard");
    await expect(s.locator(".stats > div").filter({ hasText: "Qualified leads" })).toContainText("1");
  });
  await step("journey 3: a demo request becomes a deal, a reply and a win", async () => {
    const seller = await actor("supplier"), buyer = await actor("buyer"), title = "Planner " + tag();
    await listing(seller.org, title, "SaaS");
    const b = await signedIn(buyer, "#/discover?q=" + encodeURIComponent(title));
    await b.getByText("Request demo", { exact: true }).click();
    await fill(b, { note: "A demo for 20 users" });
    await b.locator("[name=consent]").check();
    await button(b, "Send").click();
    await expect(b.getByText("Inquiry sent.")).toBeVisible();
    const s = await signedIn(seller, "#/pipeline");
    await s.getByRole("button", { name: new RegExp(title) }).first().click();
    const panel = s.getByRole("dialog", { name: title });
    await expect(panel).toContainText(buyer.email);
    await fill(panel.locator("form").filter({ has: button(s, "Send message") }), { body: "Tomorrow at ten?" });
    await button(panel, "Send message").click();
    await expect(panel.getByRole("list", { name: "Messages, newest first" })).toContainText("Tomorrow at ten?");
    await button(b, "Open your inbox").click();
    await b.locator(".threads button").first().click();
    await expect(b.getByRole("log")).toContainText("Tomorrow at ten?");
    await button(panel, "Move to…").click();
    await s.getByRole("radio", { name: "Won" }).check();
    await button(s, "Move deal").click();
    await expect(s.getByText(/moved to Won/)).toBeVisible();
    await s.reload();
    await expect(s.getByRole("dialog", { name: title })).toContainText("Won");
  });
  await step("journey 10: invitation, role, revoked access and a second invitation", async () => {
    const owner = await actor("supplier"), email = tag() + "@example.test";
    const o = await signedIn(owner, "#/team");
    const invite = async () => { await fill(o, { email }); await button(o, "Invite sales manager").click(); await expect(status(o)).toContainText("Invitation saved"); };
    const join = async (page, token, invited = email) => { await fill(page, { email: invited, token, password }); await button(page, "Accept invitation").click(); };
    await invite();
    const token = await fixtureToken(email, "invite"), c = await visitor("#/join-team");
    await join(c, token, "other" + email);
    await expect(alert(c)).toBeVisible();
    await join(c, token);
    await expect(status(c)).toContainText("Invitation accepted");
    await signIn(c, email);
    await expect(status(c)).toHaveText("Signed in");
    const menu = c.getByRole("navigation", { name: "Workspace" });
    for (const [name, total] of [["Storefront", 1], ["Pipeline", 1], ["Team", 0], ["Membership", 0], ["Advertising", 0]]) await expect(button(menu, name)).toHaveCount(total);
    await o.reload();
    await expect(o.locator("section").filter({ hasText: email }).last()).toContainText("Active");
    o.on("dialog", (d) => d.accept());
    await button(o, "Revoke access").click();
    await expect(status(o)).toHaveText("Access revoked");
    await button(menu, "Leads").click();
    await expect(status(c)).toHaveText("Your session ended. Sign in to return to Leads.");
    await signIn(c, email);
    await expect(alert(c)).toHaveText("Invalid credentials");
    await invite();
    const again = await fixtureToken(email, "invite", token);
    await c.goto(url + "/app/#/join-team");
    await join(c, token);
    await expect(alert(c)).toBeVisible();
    await join(c, again);
    await expect(status(c)).toContainText("Invitation accepted");
    await signIn(c, email);
    await expect(status(c)).toHaveText("Signed in");
    expect(await count("members where email=$1 and not disabled", email)).toBe(1);
  });
  await step("journey 8: staff build and publish a journey, and the customer gets one message", async () => {
    const platform = (await one("select org from members where email='admin@example.test'")).org, name = "Lead help " + tag(), title = "Answer within a day " + tag();
    // The engagement role writes the draft. Publishing needs another permission, so an administrator does it.
    const e = await signedIn(await actor("platform", "engagement", platform), "#/journeys");
    await button(e, "New journey").click();
    await e.getByLabel("Name", { exact: true }).fill(name);
    await e.getByRole("combobox", { name: "Event", exact: true }).selectOption("lead_qualified");
    await button(e, "Add message").click();
    await button(e, "Save draft").click();
    await expect(e.getByRole("alert")).toContainText("Fix these before you publish");
    await e.getByLabel("Title", { exact: true }).fill(title);
    await e.getByLabel("Text", { exact: true }).fill("Buyers wait for your price.");
    await e.getByRole("combobox", { name: "Page that the message opens" }).selectOption("Leads");
    await button(e, "Save draft").click();
    await expect(e.getByText("Draft saved")).toBeVisible();
    const a = await signedIn(await actor("platform", "admin", platform), "#/journeys");
    await button(a, "Open " + name).click();
    await button(a, "Publish").click();
    await button(a, "Yes, publish").click();
    await expect(a.getByText("Journey published")).toBeVisible();
    const seller = await actor("supplier"), buyer = await actor("buyer"), lead = await buyer.api("lead", { listing: await listing(seller.org, "Crate " + tag()), note: "Hello", consent: true });
    await seller.api("qualify", { id: lead.id });
    // The scheduled job runs every five seconds in this stack.
    await expect.poll(() => count("notifications where org=$1 and kind='guidance' and subject like $2", seller.org, title + "%"), { timeout: 20000 }).toBe(1);
    const s = await signedIn(seller, "#/notifications");
    await button(s.getByTestId("notification").filter({ hasText: title }), "Open").click();
    await expect(s.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
    await button(a, "Refresh").click();
    await expect(a.getByRole("region", { name: "Runs" })).toContainText("done");
    expect(await count("notifications where org=$1 and kind='guidance'", seller.org)).toBe(1);
  });
  await step("journey 7: an outside channel needs a second person, an approved creative and a sourced report", async () => {
    const platform = (await one("select org from members where email='admin@example.test'")).org, seller = await actor("supplier"), title = "Pallet " + tag();
    await listing(seller.org, title);
    const s = await signedIn(seller, "#/advertising"), one_ = await signedIn(await actor("platform", "ads", platform), "#/advertising"), two = await signedIn(await actor("platform", "ads", platform), "#/advertising");
    await s.getByText("Request a campaign", { exact: true }).click();
    await s.getByLabel("Channel").selectOption({ index: 1 });
    await expect(s.getByText(/is not connected to CircumUniverse/)).toBeVisible();
    await fill(s, { objective: "Launch", audience: "Factories", budget: 5000, days: 7 });
    await button(s, "Request campaign").click();
    await expect(status(s)).toHaveText("Campaign requested");
    const panel = async (p) => { await p.reload(); await p.getByRole("button", { name: new RegExp("^Open campaign \\d+: " + title) }).click(); return p.getByRole("region", { name: /^Campaign \d+$/ }); };
    let x = await panel(one_);
    await fill(x, { proposal: "Search text for one week", fee: 500 });
    await button(x, "Send for a second check").click();
    await expect(x.getByText("Another staff member must check this proposal.")).toBeVisible();
    await button(await panel(two), "Send to the customer").click();
    await expect(status(two)).toHaveText("Campaign updated");
    x = await panel(s);
    await expect(x).toContainText("You approve a budget of ₹5,000 and a management fee of ₹500");
    await button(x, "Approve proposal").click();
    await expect(x).toContainText("Approved, not started");
    x = await panel(one_);
    await fill(x, { reference: "manual-1" });
    await button(x, "Start campaign").click();
    await expect(alert(one_)).toHaveText("The customer must approve a creative first");
    await fill(x, { headline: "Strong pallets", body: "Made in Pune" });
    await button(x, "Add creative").click();
    await expect(status(one_)).toHaveText("Creative sent to the customer");
    x = await panel(s);
    await button(x, "Approve creative").click();
    await expect(status(s)).toHaveText("Creative approved");
    x = await panel(one_);
    await fill(x, { reference: "manual-1" });
    await button(x, "Start campaign").click();
    await expect(x).toContainText("Running");
    const today = (await one("select to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD') d")).d;
    await fill(x, { day: today, impressions: 900, clicks: 12, source: "Synthetic export" });
    await button(x, "Save results").click();
    await expect(status(one_)).toHaveText("Results saved");
    await fill(formOf(x, "Complete campaign"), { spend: 4200 });
    await button(x, "Complete campaign").click();
    await expect(x).toContainText("Completed");
    x = await panel(s);
    await expect(x).toContainText("900 impressions and 12 clicks");
    await expect(x.getByRole("region", { name: "Results by day" })).toContainText("Synthetic export");
    await expect(x).toContainText("₹4,200");
  });
  await step("journey 2: reject, revise, a price that changed on the screen, and a cancelled order", async () => {
    const { seller, buyer, id, title } = await request();
    const b = await signedIn(buyer, "#/requests?request=" + id), s = await signedIn(seller, "#/requests?request=" + id);
    b.on("dialog", (d) => d.accept());
    const offer = b.getByRole("button", { name: /^Accept quotation from / }), table = b.getByRole("region", { name: "Quotation comparison" });
    await b.getByRole("button", { name: /^Reject: / }).click();
    await b.getByLabel("Reason for the supplier").fill("Too expensive");
    await button(b, "Reject quotation").click();
    await expect(table).toContainText("Rejected: Too expensive");
    await s.reload();
    await expect(s.getByText("Reason: Too expensive")).toBeVisible();
    await s.getByLabel("Total with freight").fill("90");
    await button(s, "Send revision").click();
    await expect(status(s)).toHaveText("Quotation revised");
    await b.reload();
    await expect(table).toContainText("₹90");
    await expect(offer).toBeVisible();
    // The supplier changes the price while the buyer still sees the old one.
    await seller.api("rfq_detail", { id });
    await seller.api("revise_quote", { request: id, total: 95, terms: "On delivery", days: 5 }, 409);
    const { buyer: b2, seller: s2, id: second } = await request();
    const old = await signedIn(b2, "#/requests?request=" + second), accept = old.getByRole("button", { name: /^Accept quotation from / });
    old.on("dialog", (d) => d.accept());
    await expect(accept).toBeVisible();
    await s2.api("revise_quote", { request: second, total: 250, terms: "On delivery", days: 5 });
    await accept.click();
    await expect(alert(old)).toContainText("The page now shows the latest version");
    await expect(old.getByRole("region", { name: "Quotation comparison" })).toContainText("₹250");
    expect(await count("orders where request=$1", second)).toBe(0);
    // Two fast clicks place one order.
    await offer.dblclick();
    await expect(b.getByRole("button", { name: /^Track order / })).toBeVisible();
    expect(await count("orders where request=$1", id)).toBe(1);
    const placed = (await one("select id from orders where request=$1", id)).id;
    await seller.api("order_confirm", { id: placed });
    await s.goto(url + "/app/#/orders?order=" + placed);
    await expect(button(s, "Mark as dispatched")).toBeVisible();
    await b.goto(url + "/app/#/orders?order=" + placed);
    await button(b, "Cancel order").click();
    await b.getByLabel("Why do you cancel?").fill("Wrong size");
    await button(b, "Send cancellation").click();
    await expect(b.getByText(/must agree\./)).toBeVisible();
    // The supplier still has the old page open.
    await button(s, "Mark as dispatched").click();
    await expect(alert(s)).toHaveText("Answer the cancellation request first");
    await button(s, "Agree to cancel").click();
    await expect(s.getByText("Cancelled: Wrong size")).toBeVisible();
    await nav(s, "Dashboard");
    await expect(s.locator(".stats > div").filter({ hasText: "Orders won" })).toContainText("0");
    await nav(s, "Pipeline");
    await expect(s.locator("main")).toContainText(title);
  });
  await step("journeys 11 and 13: links to records and files of another business show nothing", async () => {
    const { buyer, seller, id, quote, title } = await request(), stranger = await actor("supplier"), rival = await actor("buyer");
    const { thread } = await buyer.api("thread_start", { request: id, supplier: seller.org, body: "Private words" });
    const file = await buyer.api("file_upload", { name: "plan.pdf", data: Buffer.from("%PDF-1.7\nprivate").toString("base64") });
    await buyer.api("thread_send", { id: thread, body: "See the file", files: [file.id], key: randomUUID() });
    const placed = (await buyer.api("accept", { id: quote, revision: 1 })).id, deal = (await one("select id from deals where org=$1", seller.org)).id;
    for (const [who, hashes] of [[stranger, ["requests?request=" + id, "orders?order=" + placed, "inbox?thread=" + thread, "pipeline?deal=" + deal]], [rival, ["requests?request=" + id, "orders?order=" + placed, "inbox?thread=" + thread]]]) {
      const p = await signedIn(who);
      for (const hash of hashes) {
        await p.goto(url + "/app/#/" + hash);
        await expect(p.locator("body")).toContainText(/unavailable/);
        await expect(p.locator("body")).not.toContainText(title);
      }
      expect((await p.request.get(url + "/files/" + file.id)).status()).toBe(404);
    }
    const mine = await signedIn(seller);
    expect((await mine.request.get(url + "/files/" + file.id)).status()).toBe(200);
    expect((await (await visitor()).request.get(url + "/files/" + file.id)).status()).toBe(404);
  });
  await step("recovery: a lost network says so, keeps the text and continues", async () => {
    const seller = await actor("supplier"), s = await signedIn(seller, "#/storefront");
    await s.context().setOffline(true);
    await fill(s, { bio: "Text typed without a network" });
    await button(s, "Publish storefront").click();
    await expect(alert(s)).toContainText("Connection interrupted");
    await expect(s.locator("[name=bio]")).toHaveValue("Text typed without a network");
    await s.context().setOffline(false);
    await button(s, "Publish storefront").click();
    await expect(status(s)).toHaveText("Saved");
  });
  // Older WebKit builds keep the failed file in memory, so Reload repeats the failure there (QA-15).
  await (engine === "webkit" ? todo : step)("QA-15 a page that first opened without a network loads after Reload", async () => {
    const s = await signedIn(await actor("supplier"));
    await s.context().setOffline(true);
    await s.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Products" }).click();
    await expect(s.getByText("This page did not load.")).toBeVisible();
    await s.context().setOffline(false);
    await button(s, "Reload").click();
    await expect(s.getByLabel("Search title, category or SKU")).toBeVisible();
  });
  await step("QA-01 a form never saves into the business of another account", async () => {
    const first = await actor("supplier"), second = await actor("supplier"), p = await signedIn(first, "#/storefront"), title = "Mine " + tag();
    await enter(p, second);
    const form = formOf(p, "Publish listing");
    await fill(form, { title, details: "Synthetic", price: 5 });
    await button(form, "Publish listing").click();
    await expect(p.locator("main > [role]").first()).toBeVisible();
    expect(await count("listings where org=$1", second.org)).toBe(0);
  });
  await step("QA-02 a repeat after a lost registration answer signs the person in or explains it", async () => {
    const p = await visitor("#/register");
    await p.getByLabel(/^Business type/).selectOption("buyer");
    await fill(p, { name: "Lost " + tag(), city: "Pune", evidence: "Synthetic", email: tag() + "@example.test", password });
    await p.route("**/v1/register", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
    await button(p.locator("main"), "Register").click();
    await expect(alert(p)).toContainText("Retry the same form");
    await button(p.locator("main"), "Register").click();
    await expect(p.locator("main > [role]").first()).toBeVisible();
    await expect(alert(p)).not.toHaveText("This record already exists.", { timeout: 1500 });
  });
  await step("QA-03 refresh keeps an open request, and Back closes it", async () => {
    const { buyer, title } = await request(), p = await signedIn(buyer, "#/requests");
    await button(p, "Open " + title).click();
    await expect(p.getByRole("heading", { name: title })).toBeVisible();
    await p.reload();
    await expect(p.getByRole("heading", { name: title })).toBeVisible({ timeout: 1500 });
  });
  await step("QA-05 an opened notice is read", async () => {
    const { buyer } = await request(), p = await signedIn(buyer, "#/notifications");
    await button(p.getByTestId("notification").first(), "Open").click();
    await expect(p.getByRole("heading", { level: 1, name: "Requests" })).toBeVisible();
    await expect.poll(() => count("notifications where org=$1 and read is null", buyer.org), { timeout: 1500 }).toBe(0);
  });
  await step("QA-06 an expired quotation is not the lowest open total", async () => {
    const { buyer, seller, id } = await request();
    await (await actor("supplier")).api("quote", { request: id, total: 200, terms: "On delivery", days: 5 });
    await one("alter table quotes disable trigger user");
    await one("update quotes set expires=now()-interval '1 minute' where request=$1 and supplier=$2", id, seller.org);
    await one("alter table quotes enable trigger user");
    const p = await signedIn(buyer, "#/requests?request=" + id);
    await expect(p.getByRole("region", { name: "Quotation comparison" }).locator("tbody tr").nth(1).locator("td").first()).not.toContainText("Lowest open total", { timeout: 1500 });
  });
  await step("QA-07 a pending supplier reads that the review is still open", async () => {
    const p = await signedIn(await (async () => { const a = await actor("supplier"); await one("update organizations set status='pending' where id=$1", a.org); await one("insert into reviews(org,evidence,confirmed) values($1,'Synthetic',now())", a.org); return a; })(), "#/discover");
    await expect(p.locator("main")).toContainText(/pending|waiting|being reviewed/i, { timeout: 1500 });
  });
  await step("QA-08 a failure shows plain words, not a program error", async () => {
    const p = await signedIn(await actor("supplier"), "#/storefront");
    await p.route("**/v1/store", (route) => route.fulfill({ status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" }));
    await button(p, "Publish storefront").click();
    await expect(alert(p)).toBeVisible();
    await expect(alert(p)).not.toContainText(/JSON|token|unexpected|pattern/i, { timeout: 1500 });
  });
  await step("QA-09 each page has its own document title", async () => {
    const p = await signedIn(await actor("supplier"), "#/orders");
    await expect(p).toHaveTitle(/Orders/, { timeout: 1500 });
  });
  await step("QA-10 long names fit the Advertising page at 320 px", async () => {
    const seller = await actor("supplier"), id = await listing(seller.org, "Corrugatedcartons".repeat(5));
    await seller.api("campaign", { listing: id, objective: "o", audience: "a", budget: 100, days: 5 });
    const p = await signedIn(seller, "#/advertising");
    await expect(p.locator(".ad-list li").first()).toBeVisible();
    await p.setViewportSize({ width: 320, height: 800 });
    await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth), { timeout: 1500 }).toBeLessThanOrEqual(320);
  });
  await step("no script errors", async () => expect(errors).toEqual([]));
  console.log(`QA journey in ${engine}: ${passed} passed, ${open_} open defects`);
} finally {
  await browser.close();
  await admin.end();
}
