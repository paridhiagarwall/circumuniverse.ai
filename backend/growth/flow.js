import { fixtureToken, fixtureOtp, openAccount } from "./fixture-mail.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const root = (process.env.GROWTH_URL || "http://127.0.0.1:4317") + "/v1/";
function client() {
  let cookie = "";
  return async (path, data, status = 200) => {
    const res = await fetch(root + path, {
      headers: {
        "Content-Type": "application/json",
        "X-Workspace": "growth",
        cookie,
      },
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
    });
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    const body = await res.json();
    if (status === null) return res.status;
    assert.equal(res.status, status, path + ": " + (body.error || res.status));
    return body;
  };
}
const id = randomUUID().slice(0, 10);
const account = (kind, suffix = "") => ({
  name: kind + id + suffix,
  kind,
  city: "Pune",
  evidence: "Industry registry " + id,
  email: kind + id + suffix + "@example.test",
  password: randomUUID(),
});
const login = async (role) => {
  let c = client();
  await c("login", {
    email: role + "@example.test",
    password: process.env.DEMO_PASSWORD,
    otp: ["admin", "ads"].includes(role)
      ? await fixtureOtp(role + "@example.test")
      : undefined,
  });
  return c;
};
test("authorization, lifecycle, concurrency and entitlement boundaries", async () => {
  const a = client(),
    b = client(),
    x = client(),
    anon = client();
  for (const path of [
    "verify",
    "moderate",
    "store",
    "list",
    "lead",
    "qualify",
    "rfq",
    "quote",
    "accept",
    "billing",
    "campaign",
    "advance",
    "logout",
  ])
    await anon(path, {}, 401);
  const admin = await login("admin"),
    ads = await login("ads"),
    other = await login("owner");
  const supplier = account("supplier");
  await a("register", supplier);
  // Closed until the email is confirmed. The right password gets the answer of a wrong one.
  assert.equal((await a("state")).me, null);
  await a("login", { email: supplier.email, password: supplier.password }, 401);
  const confirmation = await fixtureToken(supplier.email), opening = { email: supplier.email, password: supplier.password, token: confirmation };
  await a("confirm", { ...opening, password: supplier.password + "x" }, 401);
  await a("confirm", { ...opening, token: "0".repeat(64) }, 401);
  // Staff see a business only after its email is confirmed.
  assert.ok(!(await admin("state")).organizations.some((o) => o.name === supplier.name));
  await a("confirm", opening);
  await x("confirm", opening, 401);
  await x("register", { ...supplier, email: "other" + supplier.email }, 409);
  await openAccount(b, account("buyer"));
  await x("register", account("supplier", "x"));
  const state = (c) => c("state");
  const org = (await state(a)).me.org;
  await a("verify", { id: org }, 403);
  await a("store", { bio: "Custom tooling" }, 403);
  await b("rfq", { title: id, qty: 3 }, 403);
  const buyerOrg = (await state(b)).me.org;
  await admin("reject", {
    id: buyerOrg,
    version: 1,
    reason: "Missing reference",
  });
  assert.equal((await state(b)).review.reason, "Missing reference");
  await b("resubmit", { evidence: "Updated reference" });
  await admin("verify", { id: buyerOrg, version: 1 }, 409);
  await admin("verify", { id: buyerOrg, version: 2 });
  await admin("verify", { id: org, version: 1 });
  await a("store", { bio: "Custom tooling", version: 0 });
  await a("store", { bio: "Lost update", version: 0 }, 409);
  assert.equal((await state(a)).me.bio, "Custom tooling");
  const listing = {
    title: id,
    category: "Physical",
    price: 500,
    minimum: 1,
    details: "Stainless bearings",
  };
  await a("list", { ...listing, price: -1 }, 400);
  await a("list", { ...listing, currency: "USD" }, 400);
  const item = await a("list", listing);
  await a("list", { ...listing, title: id + "2" });
  await a("list", { ...listing, title: id + "3" }, 409);
  const edit = { ...listing, id: item.id, price: listing.price + 1 };
  await a("edit_listing", edit);
  await a("edit_listing", { ...edit, price: -1 }, 400);
  await a("edit_listing", { ...edit, title: id + "2" }, 409);
  await other("edit_listing", edit, 409);
  await b("edit_listing", edit, 403);
  await a("edit_listing", { ...listing, id: item.id });
  const spare = (await state(a)).mine.find((l) => l.title === id + "2");
  await other("remove_listing", { id: spare.id }, 409);
  await b("remove_listing", { id: spare.id }, 403);
  await a("remove_listing", { id: spare.id });
  await a("remove_listing", { id: spare.id }, 409);
  await a("edit_listing", { ...listing, id: spare.id }, 409);
  assert.ok(!(await state(a)).mine.some((l) => l.id === spare.id));
  await a("list", { ...listing, title: id + "2" });
  await a("billing", { revision: 0, plan: "Pro", outcome: "paid" }, 400);
  await a("billing", { revision: 0, plan: "Pro", simulateFailure: true });
  assert.equal((await state(a)).me.plan, "Free");
  await a("billing", { revision: 1, plan: "Pro" });
  assert.equal(
    (await a("billing", { revision: 1, plan: "Pro" })).replayed,
    true,
  );
  await a("billing", { revision: 1, plan: "Scale" }, 409);
  await a("billing", { revision: 3, plan: "Scale" }, 409);
  await a("list", { ...listing, title: id + "3" });
  await a(
    "campaign",
    {
      listing: item.id,
      budget: -3,
      objective: "Demand",
      audience: "Pune",
      days: 3,
    },
    400,
  );
  const camp = await a("campaign", {
    listing: item.id,
    budget: 1000,
    objective: "Demand",
    audience: "Pune",
    days: 3,
  });
  let version = 1;
  const step = async (c, status, code) => {
    await c(
      "advance",
      { id: camp.id, status, version, proposal: "Feature for three days", spend: 500 },
      code,
    );
    if (!code) version++;
  };
  await step(ads, "active", 409);
  await step(ads, "proposed");
  await step(other, "approved", 403);
  await step(a, "approved");
  await step(ads, "active");
  await b("lead", { listing: item.id, note: "No consent" }, 400);
  await b(
    "lead",
    {
      listing: item.id,
      consent: true,
      campaign: camp.id + 1,
      note: "Invalid attribution",
    },
    409,
  );
  const lead = await b("lead", {
    listing: item.id,
    consent: true,
    campaign: camp.id,
    note: "Need delivery next week",
  });
  const inbox = await state(a);
  assert.equal(inbox.notifications[0].kind, "inquiry");
  assert.ok(inbox.unread >= 1);
  const unseen = (await state(other)).notifications.map((n) => n.id);
  assert.ok(!unseen.includes(inbox.notifications[0].id));
  await other("read_notifications", { id: inbox.notifications[0].id });
  assert.equal((await state(a)).unread, inbox.unread);
  await a("read_notifications", { id: inbox.notifications[0].id });
  assert.equal((await state(a)).unread, 0);
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]).toString("base64");
  await a("listing_image", { id: item.id, mime: "image/jpeg", data: png }, 400);
  await other("listing_image", { id: item.id, mime: "image/png", data: png }, 409);
  await b("listing_image", { id: item.id, mime: "image/png", data: png }, 403);
  await a("listing_image", { id: item.id, mime: "image/png", data: png });
  assert.ok((await state(a)).summary.Inquiries >= 1);
  assert.ok((await state(b)).summary.Inquiries >= 1);
  assert.equal((await state(admin)).summary, null);
  await a("message", { id: lead.id, body: "We can deliver Friday" });
  await b("message", { id: lead.id, body: "Friday works" });
  await other("message", { id: lead.id, body: "Not my lead" }, 409);
  const supplierLead = (await state(a)).leads.find((l) => l.id === lead.id);
  await a("crm_note", { id: supplierLead.deal.id, body: "Private margin note" });
  assert.equal(supplierLead.messages.length, 2);
  assert.equal(supplierLead.deal.stage, "new");
  const buyerState = await state(b);
  assert.equal(buyerState.leads.find((l) => l.id === lead.id).messages.length, 2);
  assert.ok(!JSON.stringify(buyerState).includes("Private margin note"));
  assert.ok(!JSON.stringify(await state(other)).includes("Friday works"));
  await other("qualify", lead, 403);
  const denied = (await state(admin)).events[0],
    outsider = (await state(other)).me;
  assert.deepEqual(
    [denied.action, denied.actor, denied.org, denied.target],
    ["denied", outsider.id, outsider.org, lead.id],
  );
  assert.ok(!(await state(other)).leads.some((l) => l.id === lead.id));
  assert.deepEqual(await b("lead", { listing: item.id, consent: true, note: "Second need" }), { id: lead.id, continued: true });
  await a("qualify", lead);
  await step(ads, "completed");
  const cancelled = await a("campaign", {
    listing: item.id,
    budget: 100,
    objective: "Retain",
    audience: "Pune",
    days: 1,
  });
  await a("advance", { id: cancelled.id, status: "cancelled", version: 1 });
  await ads(
    "advance",
    { id: cancelled.id, status: "proposed", proposal: "Late", version: 2 },
    409,
  );
  assert.equal(
    (await state(a)).campaigns.find((x) => x.id === camp.id).qualified,
    1,
  );
  await b("rfq", { title: id, qty: 0 }, 400);
  const request = await b("rfq", { title: id, qty: 5 });
  const offer = {
    request: request.id,
    total: 2000,
    terms: "Delivered in Pune",
    days: 3,
  };
  const quote = await a("quote", offer);
  await other("quote", { ...offer, total: 2100 });
  assert.equal(
    (await state(a)).quotes.filter((q) => q.request === request.id).length,
    1,
  );
  assert.equal((await state(b)).notifications[0].kind, "quote");
  await a("revise_quote", { ...offer, total: 1900 });
  await b("revise_quote", offer, 403);
  const revised = (await state(b)).quotes.find((q) => q.id === quote.id);
  assert.deepEqual([revised.total, revised.revision], [1900, 2]);
  await b("accept", quote, 409);
  quote.revision = 2;
  const dump = await a("export", {});
  assert.ok(dump.quotations.some((q) => q.id === quote.id));
  assert.ok(!(await other("export", {})).listings.some((l) => l.id === item.id));
  await other("accept", quote, 403);
  const unrelated = await login("procurement");
  await unrelated("accept", quote, 403);
  assert.ok(!(await state(unrelated)).quotes.some((q) => q.id === quote.id));
  const statuses = await Promise.all([
    b("accept", quote, null),
    b("accept", quote, null),
  ]);
  assert.deepEqual(statuses.sort(), [200, 409]);
  assert.equal(
    (await state(b)).orders.filter((o) => o.request === request.id).length,
    1,
  );
  assert.equal((await state(a)).notifications[0].kind, "order");
  const order = (await state(b)).orders.find((o) => o.request === request.id);
  await a("rate", { id: order.id, stars: 5 }, 403);
  await b("rate", { id: order.id, stars: 4 }, 409);
  await a("order_confirm", { id: order.id });
  await a("order_dispatch", { id: order.id });
  await b("order_deliver", { id: order.id });
  await b("rate", { id: order.id, stars: 6 }, 400);
  await b("rate", { id: order.id, stars: 4, comment: "On time" });
  await b("rate", { id: order.id, stars: 1 }, 409);
  const rated = (await b("state?q=" + id)).listings.find((l) => l.id === item.id);
  assert.equal(Number(rated.rating), 4);
  assert.equal(rated.ratings, 1);
  await b("save_supplier", { id: rated.org });
  await b("save_supplier", { id: rated.org });
  assert.equal((await state(b)).saved.length, 1);
  await a("save_supplier", { id: rated.org }, 403);
  await a("suspend", { id: rated.org }, 403);
  await admin("suspend", { id: rated.org }, 400);
  await admin("suspend", { id: rated.org, reason: "Fixture suspension" });
  assert.ok(!(await b("state?q=" + id)).listings.length);
  await a("list", { ...listing, title: id + "suspended" }, 403);
  await admin("restore", { id: rated.org });
  assert.ok((await b("state?q=" + id)).listings.length);
  await b("unsave_supplier", { id: rated.org });
  assert.equal((await state(b)).saved.length, 0);
  for (let i = 4; i <= 20; i++)
    await a("list", { ...listing, title: id + "-" + i });
  await a("list", { ...listing, title: id + "-21" }, 409);
  await a("billing", { revision: 2, plan: "Scale" });
  await a("list", { ...listing, title: id + "-21" });
  await a("billing", { revision: 3, plan: "Free" });
  assert.equal((await state(a)).me.plan, "Free");
  assert.equal((await state(a)).mine.filter((x) => x.published).length, 2);
  assert.ok((await b("state?q=" + id)).listings.some((l) => l.id === item.id));
  const renew = await a("billing", { revision: 4, plan: "Pro" });
  const renewals = await Promise.all([
    a("billing", { revision: 5, plan: "Pro" }),
    a("billing", { revision: 5, plan: "Pro" }),
  ]);
  assert.equal(new Set(renewals.map((x) => x.id)).size, 1);
  assert.equal(renew.revision, 5);
  await a("billing", { revision: 6, plan: "Pro", refund: true });
  assert.deepEqual(await a("reconcile", {}), {
    count: 7,
    net: 1499 + 3999 + 1499,
  });
  await admin("moderate", { id: item.id, reason: "Fixture moderation" });
  assert.ok(!(await b("state?q=" + id)).listings.some((l) => l.id === item.id));
  let audit = await state(admin),
    foundDenial = false;
  for (let page = 0; page < 100; page++) {
    if (audit.events.some((e) => e.action === "denied")) {
      foundDenial = true;
      break;
    }
    if (!audit.feeds.events.more) break;
    audit = await admin(
      "state?eventsCursor=" + encodeURIComponent(audit.feeds.events.next),
    );
  }
  assert.ok(
    foundDenial,
    "A denial must remain accessible across bounded audit pages",
  );
  const sales = client(),
    staff = account("supplier", "sales");
  await a("invite", { email: staff.email });
  const accepted = {
    email: staff.email,
    password: staff.password,
    token: await fixtureToken(staff.email, "invite"),
  };
  await sales("join", { ...accepted, email: "unrelated@example.test" }, 409);
  await sales("join", accepted);
  await sales("join", accepted, 409);
  await sales("login", { email: staff.email, password: staff.password });
  assert.equal((await state(sales)).me.role, "sales");
  await sales("invite", { email: "nobody@example.test" }, 403);
  const invitation = (await state(a)).invitations.find(
    (row) => row.email === staff.email,
  );
  await other("revoke", { id: invitation.id }, 403);
  await a("revoke", { id: invitation.id });
  assert.equal((await state(sales)).me, null);
  await sales("login", { email: staff.email, password: staff.password }, 401);
  await a("invite", { email: staff.email });
  const password = staff.password + "-again";
  await sales("join", { email: staff.email, password, token: await fixtureToken(staff.email, "invite", accepted.token) });
  await sales("login", { email: staff.email, password: staff.password }, 401);
  await sales("login", { email: staff.email, password });
  assert.equal((await state(sales)).me.role, "sales");
  await a("logout", {});
  assert.equal((await state(a)).me, null);
});
