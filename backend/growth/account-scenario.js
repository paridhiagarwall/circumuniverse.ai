// Acceptance tests for docs/journeys/GAPS.md: G-04, G-08, G-13, G-17, G-19, G-28, G-29, G-33 and G-39.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";
import { actor, admin, all, one, randomUUID } from "./client-fixture.js";
import { lifecycleReview } from "./provider-lifecycle.js";
import { readState } from "./state.js";
import { pool } from "./db.js";
import { code, currentStep, decodeSecret } from "./totp.js";
const runtime = new pg.Pool({ user: "growth_runtime", options: "-c search_path=growth" });
test.after(() => Promise.all([admin.end(), runtime.end(), pool.end()]));
const post = async (action, body) => {
  const res = await fetch(process.env.GROWTH_URL + "/v1/" + action, { method: "POST", headers: { "X-Workspace": "growth", "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
// Runs work as the application role inside a member's session, then rolls back.
async function inside(member, work) {
  const digest = randomUUID(), db = await runtime.connect();
  await one("insert into sessions(digest,member) values($1,$2)", digest, member.id);
  try {
    await db.query("begin");
    await db.query("select set_config('growth.digest',$1,true),set_config('growth.actor',$2,true),set_config('growth.org',$3,true)", [digest, String(member.id), String(member.org)]);
    return await work(async (sql, ...args) => (await db.query(sql, args)).rows);
  } finally {
    await db.query("rollback");
    db.release();
    await one("delete from sessions where digest=$1", digest);
  }
}
const refused = (member, sql, ...args) => assert.rejects(inside(member, (rows) => rows(sql, ...args)), { code: "42501" }, sql);
const product = () => ({ title: "Item " + randomUUID().slice(0, 8), category: "Physical", details: "Demo", price: 10, minimum: 1 });
const lastEvent = (action, target) => one("select actor,detail from events where action=$1 and target is not distinct from $2 order by id desc limit 1", action, target);

test("account recovery and closure", async (t) => {
  const platform = (await one("insert into organizations(name,city,kind,status) values($1,'Pune','platform','verified') returning id", "Platform " + randomUUID())).id;
  const staff = {};
  for (const role of ["admin", "support", "security", "marketplace", "verifier", "finance"]) staff[role] = await actor("platform", role, platform);
  const second = await actor("platform", "admin", platform);
  const approve = async (who, kind, target, detail = {}, decider = staff.security) => {
    const { id } = await who.api("approval_request", { kind, target, detail, reason: "Checked by phone" });
    await decider.api("approval_decide", { id, approve: true });
    return id;
  };

  await t.test("G-39: a refused command is named in the audit", async () => {
    const owner = await actor("supplier");
    await owner.api("suspend", { id: 12345 }, 403);
    assert.deepEqual(await lastEvent("denied", 12345), { actor: owner.id, detail: "suspend" });
    assert.ok((await staff.admin.api("state")).events.some((e) => e.action === "denied" && e.detail === "suspend" && e.actor === owner.id));
  });

  await t.test("G-17: recovery gives a disabled member the same answer as an unknown address", async () => {
    const active = await actor("supplier"), disabled = await actor("supplier");
    await one("update members set disabled=true where id=$1", disabled.id);
    const answers = [];
    for (const email of [active.email, disabled.email, randomUUID() + "@example.test"]) answers.push(await post("recover", { email }));
    assert.equal(answers[0].status, 200);
    assert.deepEqual(answers[1], answers[0]);
    assert.deepEqual(answers[2], answers[0]);
    assert.equal(await one("select 1 from password_resets where member=$1", disabled.id), undefined);
    assert.ok(await one("select 1 from password_resets where member=$1", active.id));
  });

  await t.test("G-04: a suspended owner sees the reason and keeps the records, but cannot trade", async () => {
    const owner = await actor("supplier"), buyer = await actor("buyer"), other = (await actor("supplier")).org;
    const { id: listing } = await owner.api("list", product());
    await staff.admin.api("suspend", { id: owner.org }, 400);
    await staff.admin.api("suspend", { id: owner.org, reason: "Two reports of fake stock" });
    await staff.admin.api("suspend", { id: buyer.org, reason: "Unpaid orders" });
    assert.equal((await lastEvent("business_suspended", owner.org)).detail, "Two reports of fake stock");
    for (const [who, reason] of [[owner, "Two reports of fake stock"], [buyer, "Unpaid orders"]]) {
      const { account, me } = await who.api("state");
      assert.deepEqual([me.status, account.suspension.reason], ["suspended", reason]);
      assert.ok(account.suspension.since);
      await who.api("ticket_open", { subject: "Please review", body: "We sent the invoices" });
      assert.equal((await who.api("export", {})).organization.suspension_reason, reason);
    }
    assert.ok((await owner.api("export", {})).listings.some((l) => l.id === listing));
    for (const [command, body] of Object.entries({ list: product(), edit_listing: { ...product(), id: listing }, store: { bio: "New", version: 1 }, quote: { request: 1, total: 1, terms: "x" }, campaign: { listing, objective: "x", audience: "x", budget: 100, days: 5 }, billing: { revision: 1, plan: "Pro" } }))
      await owner.api(command, body, 403);
    for (const [command, body] of Object.entries({ rfq: { title: "x", qty: 1 }, lead: { listing, note: "x", consent: true }, accept: { id: 1, revision: 1 } })) await buyer.api(command, body, 403);
    // The owner cannot change the reason or lift the suspension with direct SQL. Staff cannot suspend without a reason.
    await refused(owner, "update organizations set suspension_reason='None' where id=$1", owner.org);
    await refused(owner, "update organizations set status='verified' where id=$1", owner.org);
    await assert.rejects(inside(staff.admin, (rows) => rows("update organizations set status='suspended' where id=$1", other)), { code: "22023" });
    await staff.admin.api("restore", { id: owner.org });
    assert.equal((await owner.api("state")).account.suspension, null);
    await owner.api("edit_listing", { ...product(), id: listing });
    // The two-person path stores the reason too.
    await approve(staff.security, "suspend_business", owner.org, {}, staff.admin);
    assert.equal((await owner.api("state")).account.suspension.reason, "Checked by phone");
  });

  await t.test("G-04: a suspended owner can ask to cancel, and nothing else at the payment provider", async () => {
    const owner = await actor("supplier"), rival = await actor("supplier"), sales = await actor("supplier", "sales", owner.org);
    const intents = {};
    for (const who of [owner, rival]) {
      intents[who.org] = randomUUID();
      await one("insert into provider_intents(id,org,plan,client_key,provider_plan_id,state) values($1,$2,'Pro',$3,'plan_x','ready')", intents[who.org], who.org, randomUUID());
    }
    await one("update organizations set status='suspended',suspension_reason='Test' where id=$1", owner.org);
    const ask = (who, body) => inside(who, async (rows) => {
      const first = async (...args) => (await rows(...args))[0];
      const check = (ok, status = 400) => { if (!ok) throw Object.assign(Error("refused"), { status }); };
      const [me] = await rows("select m.id,m.role,o.id org,o.kind,o.status from members m join organizations o on o.id=m.org where m.id=$1", who.id);
      return lifecycleReview({ action: "provider_review_request", body, me, key: randomUUID(), rows, one: first, check, allow: (ok) => check(ok, 403), conflict: (ok) => check(ok, 409), event: () => {}, config: { available: true } });
    });
    assert.equal((await ask(owner, { kind: "cancellation", intent: intents[owner.org], reason: "Closing" })).state, "pending");
    await assert.rejects(ask(owner, { kind: "cancellation", intent: intents[rival.org], reason: "Closing" }), { status: 404 });
    await assert.rejects(ask(owner, { kind: "refund", intent: intents[owner.org], payment: "pay_1", reason: "Refund" }), { status: 403 });
    await assert.rejects(ask(sales, { kind: "cancellation", intent: intents[owner.org], reason: "Closing" }), { status: 403 });
    assert.equal((await inside(owner, (rows) => rows("select id from provider_intents"))).length, 1);
    assert.equal((await inside(sales, (rows) => rows("select id from provider_intents"))).length, 0);
    await refused(owner, "insert into provider_intents(id,org,plan,client_key,provider_plan_id) values($1,$2,'Pro',$3,'plan_x')", randomUUID(), owner.org, randomUUID());
    await refused(owner, "insert into provider_reviews(id,org,intent,requester,client_key,kind,payment_id,reason) values($1,$2,$3,$4,$5,'refund','pay_1','x')", randomUUID(), owner.org, intents[owner.org], owner.id, randomUUID());
  });

  await t.test("G-13: hiding needs a reason, the supplier can ask for a review, and staff can restore", async () => {
    const owner = await actor("supplier"), rival = await actor("supplier"), buyer = await actor("buyer");
    const item = product(), { id } = await owner.api("list", item);
    const mine = async () => (await owner.api("state")).mine.find((l) => l.id === id);
    const visible = async () => (await buyer.api("state?q=" + encodeURIComponent(item.title))).listings.some((l) => l.id === id);
    assert.equal((await mine()).state, "live");
    await staff.marketplace.api("moderate", { id }, 400);
    await assert.rejects(inside(staff.marketplace, (rows) => rows("update listings set visible=false where id=$1", id)), { code: "22023" });
    await staff.marketplace.api("moderate", { id, reason: "The photo shows another brand" });
    assert.equal((await lastEvent("listing_hidden", id)).detail, "The photo shows another brand");
    assert.deepEqual([(await mine()).state, (await mine()).hold_reason, await visible()], ["held", "The photo shows another brand", false]);
    await refused(owner, "update listings set hold_reason='None' where id=$1", id);
    assert.deepEqual((await owner.api("hidden_products", {})).products, [{ id, title: item.title, reason: "The photo shows another brand", asked: null }]);
    await rival.api("listing_review_ask", { id, body: "Not mine" }, 404);
    const { ticket } = await owner.api("listing_review_ask", { id, body: "The photo is replaced" });
    await owner.api("listing_review_ask", { id, body: "Again" }, 409);
    assert.equal((await one("select count(*)::int n from tickets where org=$1", owner.org)).n, 1, "a refused request leaves no ticket");
    assert.ok((await owner.api("hidden_products", {})).products[0].asked);
    await staff.support.api("held_listings", {}, 403);
    const held = (await staff.marketplace.api("held_listings", {})).listings;
    assert.deepEqual([held[0].id, held[0].ticket, held[0].request], [id, ticket, "The photo is replaced"]);
    await owner.api("listing_show", { id }, 403);
    await staff.marketplace.api("listing_show", { id });
    assert.deepEqual([(await mine()).state, (await mine()).hold_reason, await visible()], ["live", null, true]);
    await staff.marketplace.api("listing_show", { id }, 409);
    // A product that the supplier archived is not a staff decision.
    await owner.api("catalog_archive", { id });
    assert.equal((await mine()).state, "archived");
    await staff.marketplace.api("listing_show", { id }, 409);
    await refused(staff.marketplace, "update listings set visible=true where id=$1", id);
  });

  await t.test("G-13: a product over the plan limit has its own state", async () => {
    const owner = await actor("supplier");
    await one("update organizations set plan='Pro',ends=now()+interval '5 days' where id=$1", owner.org);
    for (let i = 0; i < 3; i++) await owner.api("list", product());
    await one("update organizations set plan='Free',ends=null where id=$1", owner.org);
    assert.deepEqual((await owner.api("state")).mine.map((l) => l.state), ["over_limit", "live", "live"]);
  });

  await t.test("G-33: waiting businesses come first, the oldest on top", async () => {
    const waiting = [];
    for (const age of [3, 9, 6]) {
      const who = await actor("supplier");
      await one("update organizations set status='pending' where id=$1", who.org);
      await one("insert into reviews(org,evidence,submitted,confirmed) values($1,'REG',now()-$2*interval '1 year',now())", who.org, age);
      waiting.push(who.org);
    }
    for (let i = 0; i < 26; i++) await actor("buyer");
    const first = await staff.verifier.api("state"), list = first.organizations;
    assert.deepEqual(list.slice(0, 3).map((o) => o.id), [waiting[1], waiting[2], waiting[0]]);
    assert.ok(list[0].submitted);
    const last = list.findLastIndex((o) => o.status === "pending");
    assert.ok(list.slice(0, last + 1).every((o) => o.status === "pending"));
    const next = (await staff.verifier.api("state?organizationsCursor=" + first.feeds.organizations.next)).organizations;
    assert.ok(next.length && next.every((o) => o.status !== "pending" && !list.some((l) => l.id === o.id)));
  });

  await t.test("G-19: a billing review names the business, the plan and the payment", async () => {
    const owner = await actor("supplier"), intent = randomUUID(), id = randomUUID(), payment = "pay_" + randomBytes(8).toString("hex");
    await one("insert into provider_intents(id,org,plan,client_key,provider_plan_id,state) values($1,$2,'Scale',$3,'plan_x','ready')", intent, owner.org, randomUUID());
    await one("insert into provider_settlements(payment_id,intent,amountminor,currency,period_end) values($1,$2,399900,'INR',now()+interval '9 days')", payment, intent);
    await one("insert into provider_reviews(id,org,intent,requester,client_key,kind,reason,created) values($1,$2,$3,$4,$5,'cancellation','Too expensive',now()-interval '9 years')", id, owner.org, intent, owner.id, randomUUID());
    const { name } = await one("select name from organizations where id=$1", owner.org);
    // The local stack has no provider, so the same read runs here with the fixture settings.
    Object.assign(process.env, { GROWTH_PAYMENT_MODE: "provider_fixture", RZP_WEBHOOK_SECRET: randomBytes(32).toString("hex") });
    try {
      const { checkout } = await inside(staff.admin, (rows) => readState(rows, { id: staff.admin.id, org: platform, role: "admin", kind: "platform", status: "verified" }, {}));
      const request = checkout.requests.find((r) => r.id === id);
      assert.deepEqual([request.business, request.plan, request.payment.id, Number(request.payment.amountminor)], [name, "Scale", payment, 399900]);
    } finally {
      delete process.env.GROWTH_PAYMENT_MODE;
      delete process.env.RZP_WEBHOOK_SECRET;
    }
  });

  await t.test("G-28: every table is in the export or named as left out", async () => {
    const covered = (await all("select unnest(tables) name from export_sections() union all select unnest(tables) from export_omitted()")).map((r) => r.name);
    const tables = (await all("select relname name from pg_class where relnamespace='growth'::regnamespace and relkind='r'")).map((r) => r.name);
    assert.deepEqual(tables.filter((name) => name !== "organizations" && !covered.includes(name)), [], "Add each new table to export_sections() or export_omitted()");
    assert.equal(new Set(covered).size, covered.length, "one table has one place");
  });

  await t.test("G-28: the export holds the records of the caller only, in pages", async () => {
    const owner = await actor("supplier"), rival = await actor("supplier"), buyer = await actor("buyer"), sales = await actor("supplier", "sales", owner.org);
    const { id: listing } = await owner.api("list", product());
    await buyer.api("lead", { listing, note: "Need 50", consent: true });
    const [lead] = (await owner.api("state")).leads;
    await owner.api("message", { id: lead.id, body: "We can deliver" });
    const { id: ticket } = await owner.api("ticket_open", { subject: "Invoice", body: "Where is it?" });
    await staff.support.api("ticket_note", { id: ticket, body: "INTERNAL-NOTE" });
    await one("insert into tasks(org,title,author) select $1,'Task '||n,$2 from generate_series(1,1203) n", owner.org, owner.id);
    const file = await owner.api("export", {});
    assert.deepEqual([file.members.length, file.listings[0].id, file.inquiries[0].note, file.messages[0].body, file.messages[0].sent, file.tickets[0].id], [2, listing, "Need 50", "We can deliver", true, ticket]);
    assert.ok(file.deals.length && file.activity.length && file.left_out.length);
    const text = JSON.stringify(file);
    for (const secret of ["INTERNAL-NOTE", '"hash"', '"digest"', '"secret"', '"client_key"']) assert.equal(text.includes(secret), false, secret);
    assert.deepEqual([file.tasks.length, file.more], [500, { tasks: 500 }]);
    const titles = file.tasks.map((x) => x.title);
    for (let start = file.more.tasks; start !== undefined; ) {
      const page = await owner.api("export", { section: "tasks", start });
      titles.push(...page.tasks.map((x) => x.title));
      start = page.more.tasks;
    }
    assert.equal(new Set(titles).size, 1203);
    const other = await rival.api("export", {});
    assert.deepEqual([other.listings, other.inquiries, other.messages, other.tasks, other.tickets], [[], [], [], [], []]);
    assert.equal((await buyer.api("export", {})).messages[0].sent, false);
    // Sales staff get the shared work records, and the file says what is missing.
    const partial = await sales.api("export", {});
    assert.equal("payments" in partial || "members" in partial, false);
    assert.ok(partial.left_out.some((x) => x.why.startsWith("Only the owner")));
    await sales.api("export", { section: "payments" }, 400);
    await owner.api("export", { section: "sessions" }, 400);
    await owner.api("export", { section: "tasks", start: -1 }, 400);
    await staff.admin.api("export", {}, 403);
    assert.equal((await lastEvent("data_exported", null)).actor, sales.id);
  });

  await t.test("G-08: a second person approves a reset, and the member must enroll again", async () => {
    const owner = await actor("supplier"), sales = await actor("supplier", "sales", owner.org), password = randomBytes(16).toString("hex");
    await one("update organizations set plan='Pro',ends=now()+interval '5 days' where id=$1", owner.org);
    await one("insert into invitations(org,email,digest,expires,accepted) values($1,$2,$3,now(),$4)", owner.org, sales.email, randomUUID(), sales.id);
    const setUp = (who) => one("insert into mfa_factors(member,secret,recovery) values($1,$2,array['old'])", who.id, randomBytes(48));
    await setUp(sales);
    await setUp(owner);
    await one("update members set hash=$2 where id=$1", sales.id, await bcrypt.hash(password, 4));
    const request = (who, target, detail, status = 200) => who.api("approval_request", { kind: "reset_mfa", target, detail, reason: "Lost phone" }, status);
    await sales.api("authenticator_reset_ask", { member: sales.id, body: "Lost" }, 403);
    const { ticket } = await owner.api("authenticator_reset_ask", { member: sales.id, body: "The phone is lost" });
    await owner.api("authenticator_reset_ask", { member: owner.id, body: "Mine" }, 404);
    // The identity check is required and must fit the member and the ticket.
    await request(staff.support, sales.id, {}, 400);
    await request(staff.support, sales.id, { identity: "known_person" }, 400);
    await request(staff.support, sales.id, { identity: "signed_in_owner" }, 409);
    await request(staff.support, owner.id, { identity: "signed_in_owner", ticket: String(ticket) }, 409);
    await request(staff.support, (await actor("supplier")).id, { identity: "registry_callback" }, 409);
    await request(staff.marketplace, sales.id, { identity: "registry_callback" }, 403);
    const { id } = await request(staff.support, sales.id, { identity: "signed_in_owner", ticket: String(ticket) });
    await staff.support.api("approval_decide", { id, approve: true }, 403);
    await sales.api("state");
    const shown = (await staff.security.api("approvals_list", {})).approvals.find((a) => a.id === id);
    assert.deepEqual([shown.subject, shown.detail], [sales.email, { identity: "signed_in_owner", ticket: String(ticket) }]);
    await staff.security.api("approval_decide", { id, approve: true });
    assert.equal((await one("select count(*)::int n from sessions where member=$1", sales.id)).n, 0);
    assert.deepEqual(await lastEvent("mfa_reset", sales.id), { actor: staff.security.id, detail: "Lost phone" });
    // The password alone no longer opens the account. It shows the setup key.
    const wrong = await post("login", { email: sales.email, password: "wrong-password" });
    assert.equal(/Add this key/.test(wrong.body.error), false);
    const first = await post("login", { email: sales.email, password });
    assert.equal(first.status, 401);
    const secret = decodeSecret(first.body.error.match(/: ([A-Z2-7]{32})$/)[1]);
    assert.equal((await post("login", { email: sales.email, password, recoveryCode: "a".repeat(24) })).status, 401);
    assert.equal((await post("login", { email: sales.email, password, otp: code(secret, currentStep()) })).status, 200);
    assert.equal((await one("select enroll from mfa_factors where member=$1", sales.id)).enroll, false);
    assert.equal((await post("login", { email: sales.email, password })).status, 401);
    // After the time limit the account stays closed until staff start again.
    await approve(staff.support, "reset_mfa", sales.id, { identity: "registry_callback" });
    await one("update mfa_factors set pending_expires=now()-interval '1 minute' where member=$1", sales.id);
    const late = await post("login", { email: sales.email, password });
    assert.deepEqual([late.status, /Add this key/.test(late.body.error)], [401, false]);
    await approve(staff.support, "reset_mfa", sales.id, { identity: "registry_callback" });
    assert.match((await post("login", { email: sales.email, password })).body.error, /Add this key/);
  });

  await t.test("G-08: staff resets need an administrator and another person", async () => {
    await one("insert into mfa_factors(member,secret) values($1,$2),($3,$2)", staff.finance.id, randomBytes(48), staff.security.id);
    const detail = { identity: "known_person" }, ask = (who, target, status) => who.api("approval_request", { kind: "reset_mfa", target, detail, reason: "Lost phone" }, status);
    await ask(staff.support, staff.finance.id, 409);
    await ask(staff.admin, staff.admin.id, 403);
    const { id } = await ask(staff.admin, staff.security.id);
    await staff.security.api("approval_decide", { id, approve: true }, 403);
    await second.api("approval_decide", { id, approve: true });
    assert.equal((await one("select enroll from mfa_factors where member=$1", staff.security.id)).enroll, true);
    await one("insert into sessions(digest,member) values($1,$2)", randomUUID(), staff.security.id);
    staff.security = await actor("platform", "security", platform);
  });

  await t.test("G-29: the owner asks, two people close, and two people remove personal data", async () => {
    const owner = await actor("supplier"), sales = await actor("supplier", "sales", owner.org), buyer = await actor("buyer");
    await one("update organizations set plan='Pro',ends=now()+interval '5 days' where id=$1", owner.org);
    const item = product(), { id: listing } = await owner.api("list", item);
    await buyer.api("lead", { listing, note: "Hello", consent: true });
    await one("insert into invitations(org,email,digest,expires) values($1,'open@example.test',$2,now()+interval '1 day')", owner.org, randomUUID());
    const terms = await owner.api("closure_terms", {});
    assert.ok(terms.ends.length && terms.kept.every((k) => k.records && k.why) && terms.erased && terms.period);
    await sales.api("closure_request", { reason: "Bye" }, 403);
    await owner.api("closure_request", {}, 400);
    await staff.security.api("approval_request", { kind: "close_business", target: owner.org, reason: "x" }, 409);
    const { id } = await owner.api("closure_request", { reason: "We stop trading" });
    await owner.api("closure_request", { reason: "Again" }, 409);
    const { closure } = (await owner.api("state")).account;
    assert.deepEqual([closure.id, closure.state, closure.reason], [id, "requested", "We stop trading"]);
    assert.equal((await sales.api("state")).account.closure, null);
    await owner.api("closure_withdraw", {});
    await owner.api("closure_withdraw", {}, 409);
    const next = await owner.api("closure_request", { reason: "We stop trading" });
    await staff.support.api("closures_list", {}, 403);
    await staff.security.api("closure_decline", { id: next.id, reason: "Finish order 7 first" });
    assert.equal((await owner.api("state")).account.closure.note, "Finish order 7 first");
    await owner.api("closure_request", { reason: "Order 7 is done" });
    // A closed business must not keep paying.
    const intent = randomUUID();
    await one("insert into provider_intents(id,org,plan,client_key,provider_plan_id,state,provider_status) values($1,$2,'Pro',$3,'plan_x','ready','active')", intent, owner.org, randomUUID());
    assert.match((await staff.security.api("approval_request", { kind: "close_business", target: owner.org, reason: "x" }, 409)).error, /End the subscription/);
    await one("update provider_intents set provider_status='cancelled' where id=$1", intent);
    assert.equal((await staff.security.api("closures_list", {})).closures.find((c) => c.org === owner.org).billing_open, false);
    const before = await one("select (select count(*) from listings) l,(select count(*) from leads) d,(select count(*) from members) m,(select count(*) from organizations) o");
    await approve(staff.security, "close_business", owner.org, {}, staff.admin);
    for (const who of [owner, sales]) assert.equal((await who.api("state")).me, null);
    assert.deepEqual(await one("select status,(select bool_and(disabled) from members where org=o.id) locked,(select count(*)::int from invitations where org=o.id and accepted is null and revoked is null) open from organizations o where id=$1", owner.org), { status: "closed", locked: true, open: 0 });
    assert.equal((await buyer.api("state?q=" + encodeURIComponent(item.title))).listings.length, 0);
    assert.deepEqual(await one("select (select count(*) from listings) l,(select count(*) from leads) d,(select count(*) from members) m,(select count(*) from organizations) o"), before);
    assert.equal((await one("select email from members where id=$1", owner.id)).email, owner.email, "personal data stays until the second approval");
    await staff.admin.api("restore", { id: owner.org }, 409);
    // One person cannot remove personal data.
    const { id: erase } = await staff.security.api("approval_request", { kind: "erase_members", target: owner.org, reason: "The owner asked" });
    await staff.security.api("approval_decide", { id: erase, approve: true }, 403);
    await staff.admin.api("approval_decide", { id: erase, approve: true });
    for (const who of [owner, sales]) assert.deepEqual(await one("select email,hash from members where id=$1", who.id), { email: `erased-${who.id}@erased.invalid`, hash: "erased" });
    assert.equal((await one("select count(*)::int n from invitations where org=$1 and email like '%@example.test'", owner.org)).n, 0);
    assert.equal((await one("select count(*)::int n from leads where listing=$1", listing)).n, 1);
    await staff.security.api("approval_request", { kind: "erase_members", target: owner.org, reason: "Again" }, 409);
    assert.equal((await lastEvent("members_erased", owner.org)).actor, staff.admin.id);
  });

  await t.test("internal functions and tables are closed to the application role", async () => {
    const owner = await actor("supplier");
    for (const sql of ["select close_business(1)", "select erase_members(1)", "select * from closures", "select * from export_sections()", "select billing_open(1)", "update listings set hold_ticket=1", "update events set detail='x'", "update organizations set suspended_at=null"]) await refused(staff.admin, sql);
    await refused(owner, "select closures_list()");
    await refused(owner, "select * from held_listings()");
    await refused(owner, "select closure_decline(1,'x')");
    await refused(staff.admin, "select closure_request('x')");
    await refused(staff.admin, "select export_page(null,0,10)");
  });
});
