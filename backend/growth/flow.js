import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const root = "http://127.0.0.1:4317/v1/";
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
  email: kind + id + suffix + "@example.test",
  password: randomUUID(),
});
const login = async (role) => {
  let c = client();
  await c("login", {
    email: role + "@example.test",
    password: process.env.DEMO_PASSWORD,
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
  await x("register", { ...supplier, email: "other" + supplier.email }, 409);
  await b("register", account("buyer"));
  await x("register", account("supplier", "x"));
  const state = (c) => c("state");
  const org = (await state(a)).me.org;
  await a("verify", { id: org }, 403);
  await a("store", { bio: "Custom tooling" }, 403);
  await b("rfq", { title: id, qty: 3 }, 403);
  await admin("verify", { id: (await state(b)).me.org });
  await admin("verify", { id: org });
  await a("store", { bio: "Custom tooling" });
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
  await a("billing", { revision: 0, plan: "Pro", outcome: "failed" });
  assert.equal((await state(a)).me.plan, "Free");
  await a("billing", { revision: 1, plan: "Pro", outcome: "paid" });
  await a("billing", { revision: 1, plan: "Pro", outcome: "paid" }, 409);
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
  const step = (c, status, code) =>
    c(
      "advance",
      { id: camp.id, status, proposal: "Feature for three days", spend: 500 },
      code,
    );
  await step(ads, "active", 409);
  await step(ads, "proposed");
  await step(other, "approved", 403);
  await step(a, "approved");
  await step(ads, "active");
  await b(
    "lead",
    { listing: item.id, campaign: camp.id + 1, note: "Invalid attribution" },
    409,
  );
  const lead = await b("lead", {
    listing: item.id,
    campaign: camp.id,
    note: "Need delivery next week",
  });
  await other("qualify", lead, 403);
  const denied = (await state(admin)).events[0],
    outsider = (await state(other)).me;
  assert.deepEqual(
    [denied.action, denied.actor, denied.org, denied.target],
    ["denied", outsider.id, outsider.org, lead.id],
  );
  assert.ok(!(await state(other)).leads.some((l) => l.id === lead.id));
  await b("lead", { listing: item.id, note: "Duplicate" }, 409);
  await a("qualify", lead);
  await step(ads, "completed");
  const cancelled = await a("campaign", {
    listing: item.id,
    budget: 100,
    objective: "Retain",
    audience: "Pune",
    days: 1,
  });
  await a("advance", { id: cancelled.id, status: "cancelled" });
  await ads(
    "advance",
    { id: cancelled.id, status: "proposed", proposal: "Late" },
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
  for (let i = 4; i <= 20; i++)
    await a("list", { ...listing, title: id + "-" + i });
  await a("list", { ...listing, title: id + "-21" }, 409);
  await a("billing", { revision: 2, plan: "Scale", outcome: "paid" });
  await a("list", { ...listing, title: id + "-21" });
  await a("billing", { revision: 3, plan: "Free", outcome: "cancelled" });
  assert.equal((await state(a)).me.plan, "Free");
  assert.equal((await state(a)).mine.filter((x) => x.published).length, 2);
  assert.ok((await b("state?q=" + id)).listings.some((l) => l.id === item.id));
  await admin("moderate", item);
  assert.ok(!(await b("state?q=" + id)).listings.some((l) => l.id === item.id));
  assert.ok((await state(admin)).events.some((e) => e.action === "denied"));
  await a("logout", {});
  assert.equal((await state(a)).me, null);
});
