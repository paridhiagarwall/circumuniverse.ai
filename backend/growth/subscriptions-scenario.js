import test from "node:test";
import assert from "node:assert/strict";
import { actor, admin, one, randomUUID } from "./client-fixture.js";
import { planCatalog } from "./plans.js";
test.after(() => admin.end());
const near = (actual, expected, slack = 2) => assert.ok(Math.abs(actual - expected) <= slack, actual + " is not near " + expected);
const org = (id) => one("select * from organizations where id=$1", id);
// Moves the whole paid period back in time, as if days had passed.
const pass = (id, days) => one("update organizations set ends=ends-$2*interval '1 day',period_start=period_start-$2*interval '1 day',anchor=anchor-$2*interval '1 day' where id=$1", id, days);
const read = (who) => who.api("subscription", {});
async function change(who, plan, cycle = "monthly", status = 200, extra = {}) {
  const quote = await who.api("subscription_preview", { plan, cycle });
  return who.api("subscription_change", { plan, cycle, due: quote.due, revision: (await org(who.org)).revision, ...extra }, status);
}
const renew = async (who, outcome = "paid", status = 200) => who.api("subscription_renew", { outcome, revision: (await org(who.org)).revision }, status);
const span = (o) => (o.ends - o.period_start) / 86400000;

test("subscription engine", async (t) => {
  await t.test("only a verified owner can use it, and only offered plans are for sale", async () => {
    const seller = await actor("supplier"), sales = await actor("supplier", "sales", seller.org), buyer = await actor("buyer");
    await sales.api("subscription", {}, 403);
    await buyer.api("subscription_change", { plan: "Pro", due: 0, revision: 0 }, 403);
    for (const plan of ["Starter", "Enterprise"]) await seller.api("subscription_preview", { plan }, 409);
    await seller.api("subscription_change", { plan: "Pro", cycle: "monthly", due: 1, revision: 0 }, 409);
    await seller.api("subscription_preview", { plan: "Pro", cycle: "weekly" }, 400);
  });
  await t.test("one trial, no charge, and it ends by itself", async () => {
    const seller = await actor("supplier");
    await seller.api("trial_start", {});
    let now = await read(seller);
    assert.deepEqual([now.current, now.trial, now.limits.listings], ["Pro", true, planCatalog.Pro.listings]);
    await seller.api("trial_start", {}, 409);
    await one("update organizations set ends=now()-interval '1 minute' where id=$1", seller.org);
    now = await read(seller);
    assert.deepEqual([now.current, now.limits.listings], ["Free", 2]);
    await seller.api("trial_start", {}, 409);
    assert.equal((await one("select count(*)::int n from payments where org=$1", seller.org)).n, 0);
    // A paid plan after a trial starts a full new period.
    assert.equal((await change(seller, "Pro")).due, planCatalog.Pro.monthly);
    assert.equal((await org(seller.org)).trial, false);
  });
  await t.test("an upgrade charges the unused share and keeps the billing date", async () => {
    const seller = await actor("supplier");
    await change(seller, "Pro");
    await pass(seller.org, 10);
    const before = await org(seller.org), share = (before.ends - Date.now()) / (before.ends - before.period_start);
    const quote = await change(seller, "Scale");
    near(quote.due, (planCatalog.Scale.monthly - planCatalog.Pro.monthly) * share);
    const after = await org(seller.org);
    assert.deepEqual([after.plan, after.ends.getTime(), after.anchor.getTime()], ["Scale", before.ends.getTime(), before.anchor.getTime()]);
    // Monthly to annual starts a new year and gives credit for the unused days.
    const annual = await change(seller, "Scale", "annual");
    near(annual.due, planCatalog.Scale.annual - planCatalog.Scale.monthly * share);
    assert.ok(span(await org(seller.org)) >= 365);
  });
  await t.test("a downgrade waits for the period end and can be undone", async () => {
    const seller = await actor("supplier");
    await change(seller, "Scale");
    const down = await change(seller, "Pro");
    assert.deepEqual([down.kind, down.due], ["scheduled", 0]);
    assert.equal((await read(seller)).current, "Scale");
    await change(seller, "Scale");
    assert.equal((await org(seller.org)).next_plan, null);
    await change(seller, "Pro");
    const before = await org(seller.org);
    await renew(seller);
    const after = await org(seller.org);
    assert.deepEqual([after.plan, after.next_plan, after.period_start.getTime()], ["Pro", null, before.ends.getTime()]);
    assert.equal((await one("select amount from payments where org=$1 order by revision desc limit 1", seller.org)).amount, planCatalog.Pro.monthly);
  });
  await t.test("a cancelled plan keeps paid time, does not renew, and can start again", async () => {
    const seller = await actor("supplier");
    await change(seller, "Pro");
    await change(seller, "Free");
    assert.equal((await read(seller)).current, "Pro");
    await renew(seller, "paid", 409);
    await pass(seller.org, 40);
    assert.equal((await read(seller)).current, "Free");
    assert.equal((await change(seller, "Pro")).kind, "start");
    assert.equal((await org(seller.org)).next_plan, null);
  });
  await t.test("late payment never moves the anchor or adds free time", async () => {
    const seller = await actor("supplier");
    await change(seller, "Pro");
    await pass(seller.org, 32);
    const due = await org(seller.org);
    for (let i = 0; i < 3; i++) await renew(seller, "failed");
    const late = await org(seller.org);
    assert.equal(late.grace_until - due.ends, 3 * 86400000);
    assert.equal((await read(seller)).current, "Pro");
    assert.equal((await seller.api("subscription_preview", { plan: "Scale" })).kind, "late");
    await change(seller, "Scale", "monthly", 409);
    await renew(seller);
    const paid = await org(seller.org);
    assert.deepEqual([paid.period_start.getTime(), paid.grace_until], [due.ends.getTime(), null]);
    assert.ok(span(paid) <= 31);
    await pass(seller.org, 40);
    await renew(seller, "failed", 409);
    assert.equal((await read(seller)).current, "Free");
  });
  await t.test("month ends do not drift", async () => {
    const { rows } = await admin.query("with recursive r(n,e) as (select 0,'2027-01-31T00:00Z'::timestamptz union all select n+1,next_end('2027-01-31T00:00Z',e,'monthly') from r where n<3) select e from r");
    assert.deepEqual(rows.map((r) => r.e.toISOString().slice(0, 10)), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });
  await t.test("two equal requests cannot pay twice", async () => {
    const seller = await actor("supplier"), body = { plan: "Pro", cycle: "monthly", due: planCatalog.Pro.monthly, revision: 0 };
    const codes = await Promise.all([1, 2].map(() => seller.api("subscription_change", body, 200).then(() => 200, () => 409)));
    assert.deepEqual(codes.sort(), [200, 409]);
    assert.equal((await one("select count(*)::int n from payments where org=$1", seller.org)).n, 1);
    assert.equal((await seller.api("reconcile", {})).count, 1);
  });
  await t.test("seats stop new people and never remove existing ones", async () => {
    const seller = await actor("supplier");
    await seller.api("invite", { email: randomUUID() + "@example.test" });
    await seller.api("invite", { email: randomUUID() + "@example.test" }, 409);
    await change(seller, "Pro");
    for (let i = 0; i < 3; i++) await seller.api("invite", { email: randomUUID() + "@example.test" });
    await seller.api("invite", { email: randomUUID() + "@example.test" }, 409);
    await actor("supplier", "sales", seller.org);
    await one("update organizations set ends=now()-interval '9 days' where id=$1", seller.org);
    const { limits } = await read(seller);
    assert.deepEqual([limits.seats, limits.people], [2, 2]);
    await assert.rejects(actor("supplier", "sales", seller.org), /All seats/);
  });
  await t.test("staff grants need the billing permission and end on time", async () => {
    const seller = await actor("supplier"), platform = (await one("select id from organizations where kind='platform' limit 1")).id;
    const finance = await actor("platform", "finance", platform), support = await actor("platform", "support", platform);
    const body = { org: seller.org, kind: "listings", amount: 5, days: 30, reason: "Pilot agreement" };
    await support.api("plan_grant", body, 403);
    await seller.api("plan_grant", body, 403);
    const grant = await finance.api("plan_grant", body);
    assert.equal((await read(seller)).limits.listings, 7);
    await finance.api("plan_grant_end", { id: grant.id });
    assert.equal((await read(seller)).limits.listings, 2);
    await support.api("plan_enterprise", { org: seller.org, months: 12 }, 403);
    await finance.api("plan_enterprise", { org: seller.org, months: 12 });
    assert.deepEqual([(await read(seller)).current, (await read(seller)).limits.seats], ["Enterprise", planCatalog.Enterprise.seats]);
    assert.equal((await seller.api("subscription_preview", { plan: "Pro" })).kind, "unavailable");
  });
});
