// Independent security review, task CU-SEC-001. The findings are in docs/security/SECURITY_AUDIT.md.
// Plain tests hold today and must keep passing. A test marked "todo" states the wanted behaviour of an open finding.
// Remove the mark when the finding is fixed.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import http from "node:http";
import { createServer } from "node:net";
import { actor as fixtureActor, admin, all, one, randomUUID } from "./client-fixture.js";
import { fixtureToken } from "./fixture-mail.js";
import { planCatalog } from "./plans.js";
import { verifyWebhook } from "./razorpay-webhook.js";
import { toCsv as contactsCsv } from "../../growth/workspace/crm/csv.js";
import { toCsv as productsCsv } from "../../growth/workspace/catalog/csv.js";
import { code, currentStep, decodeSecret } from "./totp.js";
const runtime = new admin.constructor({ user: "growth_runtime", options: "-c search_path=growth", max: 4 });
test.after(() => Promise.all([admin.end(), runtime.end()]));
const hash = (text) => createHash("sha256").update(text).digest("hex");
const mail = () => randomUUID() + "@example.test";
const password = "correct horse battery";
// Sends exact bytes and headers. Returns the status, headers and parsed body.
function send(path, { method = "POST", body, raw, headers = {}, base = process.env.GROWTH_URL } = {}) {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(base);
    const req = http.request({ hostname, port, path, method, headers: { "content-type": "application/json", "x-workspace": "growth", ...headers } }, (res) => {
      const parts = [];
      res.on("data", (part) => parts.push(part)).on("end", () => {
        const text = Buffer.concat(parts).toString();
        let json = null;
        try { json = JSON.parse(text); } catch { /* Not JSON. */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on("error", reject);
    req.end(raw ?? (body === undefined ? undefined : JSON.stringify(body)));
  });
}
const cookieOf = (res) => res.headers["set-cookie"]?.[0].split(";")[0];
// Adds a request that returns any status, and the cookie, to the shared fixture actor.
async function actor(...args) {
  const who = await fixtureActor(...args), token = randomBytes(32).toString("hex");
  await one("insert into sessions(digest,member) values($1,$2)", hash(token), who.id);
  const cookie = "cu=" + token;
  return { ...who, cookie, digest: hash(token), raw: (action, body, headers) => send("/v1/" + action, { body, headers: { cookie, ...headers } }) };
}
// Runs SQL as the application role in a member's session, then rolls back. No member means signed out.
async function direct(member, sql, ...args) {
  const db = await runtime.connect();
  try {
    await db.query("begin");
    await db.query("select set_config('growth.digest',$1,true)", [member?.digest ?? "none"]);
    return await db.query(sql, args);
  } finally {
    await db.query("rollback");
    db.release();
  }
}
const register = (email, extra = {}, headers) => send("/v1/register", { headers, body: { email, password, name: "Org " + randomUUID(), city: "Pune", kind: "buyer", evidence: "Synthetic", ...extra } });
// A reset message has no purpose, so fixtureToken cannot select it.
async function resetToken(email) {
  for (let i = 0; i < 50; i++) {
    for (const file of (await readdir(process.env.GROWTH_MAILBOX)).filter((name) => name.endsWith(".json"))) {
      const message = JSON.parse(await readFile(process.env.GROWTH_MAILBOX + "/" + file, "utf8"));
      if (message.email === email && !message.purpose) return message.token;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw Error("No reset message");
}
const orgRow = (id) => one("select * from organizations where id=$1", id);
// Request limits count per address in memory, so limit tests use a separate process with its own counters.
async function secondServer() {
  const first = Number(new URL(process.env.GROWTH_URL).port);
  let port;
  for (let p = first + 1; p < first + 10 && !port; p++)
    port = await new Promise((done) => {
      const probe = createServer().once("error", () => done()).listen(p, "127.0.0.1", () => probe.close(() => done(p)));
    });
  assert.ok(port, "No free port next to the stack");
  const child = spawn(process.execPath, [new URL("./server.js", import.meta.url).pathname], { env: { ...process.env, PGUSER: "growth_runtime", PORT: String(port) }, stdio: "ignore" });
  const url = "http://127.0.0.1:" + port;
  for (let i = 0; i < 100; i++) {
    if (await fetch(url + "/health").then((r) => r.ok, () => false)) return { url, stop: () => new Promise((done) => { child.once("exit", done); child.kill(); }) };
    await new Promise((done) => setTimeout(done, 100));
  }
  child.kill();
  throw Error("The second server did not start");
}

test("security boundaries", async (t) => {
  const platform = (await one("select id from organizations where kind='platform' limit 1")).id;
  const roles = (await all("select distinct role from role_permissions order by role")).map((r) => r.role);
  const staff = {};
  for (const role of roles) staff[role] = await actor("platform", role, platform);
  const seller = await actor("supplier"), buyer = await actor("buyer"), rival = await actor("supplier"), stranger = await actor("buyer");
  const list = (who, title = "Item " + randomUUID().slice(0, 8)) => who.api("list", { title, category: "Physical", details: "Synthetic", price: 10, minimum: 1 });
  const propose = async (who, listing, fee = 10) => {
    const { id } = await who.api("campaign", { listing, objective: "Inquiries", audience: "Factories", budget: 1000, days: 5 });
    await staff.ads.api("advance", { id, status: "proposed", proposal: "First offer", fee, version: 1 });
    return id;
  };
  // One complete trade, so that private rows exist in most tables.
  const listing = (await list(seller)).id, spare = (await list(seller)).id;
  await seller.api("catalog_save", { id: listing, version: 0, sku: "SEC-1" });
  const lead = (await buyer.api("lead", { listing, note: "Private note", consent: true })).id;
  await seller.api("message", { id: lead, body: "Private message" });
  const request = (await buyer.api("rfq", { title: "Private request", qty: 5 })).id;
  const quote = (await seller.api("quote", { request, total: 500, terms: "Private terms", days: 5 })).id;
  await seller.api("revise_quote", { request, total: 450, terms: "Private terms", days: 5 });
  const order = (await buyer.api("accept", { id: quote, revision: 2 })).id;
  await buyer.api("rate", { id: order, stars: 5 });
  await buyer.api("save_supplier", { id: seller.org });
  await buyer.api("save_product", { id: listing });
  const contact = (await seller.api("crm_save_contact", { name: "Private contact", email: mail() })).id;
  const deal = (await seller.api("crm_save_deal", { contact, title: "Private deal" }, 200, randomUUID())).id;
  await seller.api("crm_note", { id: deal, body: "Private" });
  const task = (await seller.api("crm_save_task", { title: "Private task", deal })).id;
  const ticket = (await seller.api("ticket_open", { subject: "Private ticket", body: "Help" })).id;
  await staff.support.api("ticket_note", { id: ticket, body: "Internal only" });
  const campaign = await propose(seller, listing);
  const invited = mail();
  await seller.api("invite", { email: invited });
  const invitation = (await one("select id from invitations where email=$1", invited)).id;
  const openRequest = (await buyer.api("rfq", { title: "Open request", qty: 5 })).id;
  const openQuote = (await seller.api("quote", { request: openRequest, total: 100, terms: "Terms", days: 5 })).id;

  await t.test("tenant isolation: a stranger sees no private row in any table", async () => {
    const tables = (await all("select relname from pg_class c where relnamespace='growth'::regnamespace and relkind='r' and has_table_privilege('growth_runtime',c.oid,'select')")).map((r) => r.relname);
    // Fixed reference data without an owner.
    const reference = ["billing_settings", "plan_catalog", "role_permissions"];
    const own = { organizations: 1, members: 1 };
    const open = (await one("select count(*)::int n from requests where status='open' and expires>now()")).n;
    let filled = 0;
    for (const table of tables.filter((name) => !reference.includes(name))) {
      if ((await one(`select count(*)::int n from ${table}`)).n) filled++;
      for (const who of [null, stranger, rival]) {
        const seen = (await direct(who, `select count(*)::int n from ${table}`)).rows[0].n;
        if (table === "sessions" && who) assert.ok(seen <= 2, "own sessions only");
        else assert.equal(seen, who ? own[table] ?? (table === "requests" && who === rival ? open : 0) : 0, `${table} for ${who?.email ?? "signed out"}`);
      }
      const owned = await one("select column_name from information_schema.columns where table_schema='growth' and table_name=$1 and column_name='org'", table);
      if (owned) for (const who of [seller, buyer]) assert.equal((await direct(who, `select count(*)::int n from ${table} where org<>$1`, who.org)).rows[0].n, 0, table);
    }
    assert.ok(filled >= 25, "Too few tables hold rows: " + filled);
  });
  await t.test("tenant isolation: a stranger changes no row in any table", async () => {
    const columns = await all("select table_name t,min(column_name) c from information_schema.role_column_grants where table_schema='growth' and grantee='growth_runtime' and privilege_type='UPDATE' group by table_name");
    assert.ok(columns.length > 15);
    for (const { t: table, c } of columns)
      for (const who of [null, stranger, rival]) {
        // Triggers can refuse the statement first. That is also a refusal.
        const count = await direct(who, `update ${table} set ${c}=${c}`).then((r) => r.rowCount, (e) => (assert.match(e.code, /^(42501|23514)$/, table + " " + e.message), 0));
        assert.equal(count, table === "organizations" && who ? 1 : 0, table);
      }
    for (const table of ["saved_products", "saved_suppliers", "confirmations"]) assert.equal((await direct(rival, "delete from " + table)).rowCount, 0);
  });
  await t.test("no staff role reads private trade records", async () => {
    for (const role of roles)
      for (const table of ["contacts", "deals", "deal_activity", "tasks", "messages", "leads", "quotes", "quote_revisions", "orders", "requests", "receipts", "sandbox_receipts", "saved_products", "saved_suppliers", "confirmations", "invitations", "notifications", "listing_details"])
        assert.equal((await direct(staff[role], `select count(*)::int n from ${table} where true`)).rows[0].n, 0, role + " " + table);
  });
  await t.test("functions with owner rights refuse strangers and signed-out callers", async () => {
    const refused = {
      account_detail: [seller.org], accounts_search: ["", "", "", "", 0], approval_decide: [1, true, ""], assign_enterprise: [rival.org, 12], change_journey: [1, "publish", 1],
      close_follow_up: [1], customer_view: [seller.org], customers_page: ["", "", "", 0], decide_refund: ["pay_x", "kept", "x"], engagement_metrics: [30], open_follow_ups: [], overview: [],
      segment_preview: ["{}", null], save_segment: [null, "x", "static", null, [seller.org], null], staff_disable: [staff.admin.id], staff_invite: [mail(), "admin", hash("x")], staff_list: [], staff_uninvite: [1],
      system_health: [], test_journey: [1, seller.org], abandon_intent: [randomUUID()], approval_request: ["change_role", staff.ads.id, '{"role":"admin"}', "x"],
    };
    const empty = {
      contact_email: [lead], lead_counterparty: [lead], owns_request: [request], participated: [request], is_supplier: [seller.org], ticket_people: [ticket], support_team: [], run_names: [[seller.org]],
      open_refunds: [], approvals_list: [], graph_check: ["{}"], staff_can: ["overview.read"], revoke_sales: [invitation], approval_granted: ["campaign_activation", campaign],
    };
    const call = (name, args) => `select * from ${name}(${args.map((_, i) => "$" + (i + 1)).join(",")})`;
    for (const who of [null, stranger]) {
      for (const [name, args] of Object.entries(refused)) await assert.rejects(direct(who, call(name, args), ...args), { code: "42501" }, name);
      for (const [name, args] of Object.entries(empty)) {
        const { rows } = await direct(who, call(name, args), ...args);
        assert.ok(!rows.length || Object.values(rows[0]).every((v) => !v), name + " " + JSON.stringify(rows));
      }
    }
    for (const name of ["org_facts(1)", "segment_orgs(null,'{1}')", "crm_partner(1,1,'','rfq')", "limit_of(1,'seats')", "lock_staff(1,false)", "apply_refund('p','kept','x')", "record_event('x',1,1,1,'x')", "run_engagement(1)", "run_maintenance()", "end_campaigns()", "register_org('a','b','buyer','c','d')", "join_sales('a','b','c')", "provider_event(gen_random_uuid(),true)"])
      await assert.rejects(direct(staff.admin, "select " + name), { code: "42501" }, name);
  });
  await t.test("each database role reaches only its own tables", async () => {
    const reach = await all("select r,string_agg(relname,' ' order by relname) t from unnest(array['growth_worker','growth_delivery','growth_payments','growth_auth']) r join pg_class c on c.relnamespace='growth'::regnamespace and relkind in ('r','v') and has_table_privilege(r,c.oid,'select') group by r order by r");
    assert.deepEqual(Object.fromEntries(reach.map((x) => [x.r, x.t.split(" ")])), {
      growth_auth: ["confirmations", "members", "mfa_factors", "mfa_steps", "organizations", "password_resets", "plan_catalog", "reviews", "role_permissions", "sessions"],
      growth_delivery: ["outbox"],
      growth_payments: ["billing_settings", "organizations", "plan_catalog", "provider_events", "provider_intents", "provider_operations", "provider_refunds", "provider_settlements"],
    });
    const { n } = await one("select count(*)::int n from pg_roles where rolname like 'growth\\_%' and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolinherit)");
    assert.equal(n, 0);
    assert.equal((await one("select count(*)::int n from pg_proc p where pronamespace='growth'::regnamespace and prosecdef and (proacl is null or exists(select from aclexplode(proacl) where grantee=0) or not proconfig::text like '%pg_temp%')")).n, 0);
    for (const sql of ["select hash from members", "select * from mfa_factors", "select * from outbox", "select * from password_resets", "select * from provider_events"]) await assert.rejects(direct(staff.admin, sql), { code: "42501" }, sql);
  });
  await t.test("commands with the ids of another tenant change nothing", async () => {
    const tables = ["organizations", "listings", "listing_details", "listing_images", "leads", "messages", "requests", "quotes", "quote_revisions", "orders", "supplier_ratings", "contacts", "deals", "deal_activity", "tasks", "tickets", "ticket_messages", "campaigns", "ad_creatives", "ad_entries", "invitations", "saved_products", "saved_suppliers", "plan_grants", "payments", "approvals"];
    const snapshot = async () => Object.fromEntries(await Promise.all(tables.map(async (name) => [name, (await one(`select md5(coalesce(string_agg(x::text,'|' order by x::text),'')) h from ${name} x`)).h])));
    const before = await snapshot();
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const attacks = [
      [rival, "catalog_save", { id: listing, version: 1, sku: "X" }], [rival, "catalog_archive", { id: listing }], [rival, "catalog_restore", { id: listing }],
      [rival, "edit_listing", { id: listing, title: "x", category: "Physical", details: "x", price: 1, minimum: 1 }], [rival, "remove_listing", { id: listing }], [rival, "listing_image", { id: listing, mime: "image/png", data: png }],
      [rival, "message", { id: lead, body: "x" }], [stranger, "message", { id: lead, body: "x" }], [rival, "qualify", { id: lead }],
      [stranger, "accept", { id: openQuote, revision: 1 }], [rival, "accept", { id: openQuote }], [stranger, "rate", { id: order, stars: 1 }], [rival, "revise_quote", { request, total: 1, terms: "x", days: 1 }], [rival, "quote", { request, total: 1, terms: "x", days: 1 }],
      [rival, "crm_deal", { id: deal }], [rival, "crm_move", { id: deal, stage: "won", version: 1 }], [rival, "crm_note", { id: deal, body: "x" }], [rival, "crm_save_deal", { id: deal, title: "x", version: 1 }], [rival, "crm_save_deal", { contact, title: "x" }],
      [rival, "crm_save_contact", { id: contact, name: "x" }], [rival, "crm_save_task", { title: "x", deal }], [rival, "crm_done_task", { id: task, done: true }], [rival, "crm_save_task", { title: "x", owner: seller.id }],
      [rival, "ticket_reply", { id: ticket, body: "x" }], [stranger, "ticket_reply", { id: ticket, body: "x" }], [rival, "ticket_view", { id: ticket }],
      [rival, "advance", { id: campaign, status: "approved", version: 2 }], [rival, "ad_detail", { id: campaign }], [rival, "campaign", { listing, objective: "x", audience: "x", budget: 1, days: 1 }],
      [rival, "revoke", { id: invitation }], [rival, "read_notifications", { id: 0 }], [stranger, "customer_detail", { id: seller.org }], [stranger, "account_detail", { id: seller.org }],
      [rival, "plan_grant", { org: rival.org, kind: "seats", amount: 9, days: 9, reason: "x" }], [rival, "plan_enterprise", { org: rival.org, months: 1 }],
      [seller, "verify", { id: seller.org, version: 1 }], [seller, "suspend", { id: rival.org }], [seller, "ticket_note", { id: ticket, body: "x" }],
    ];
    for (const [who, action, body] of attacks) {
      const res = await who.raw(action, body);
      assert.ok([400, 403, 404, 409].includes(res.status), `${action} returned ${res.status} ${res.text}`);
      assert.doesNotMatch(res.text, /Private/, action);
    }
    assert.deepEqual(await snapshot(), before);
    for (const who of [rival, stranger]) {
      const everything = JSON.stringify([(await send("/v1/state?quotesRequest=" + request, { method: "GET", headers: { cookie: who.cookie } })).json, await who.api("export", {}), await who.api("tickets_mine", {})]);
      assert.doesNotMatch(everything, /Private|Internal only/);
    }
    assert.doesNotMatch(JSON.stringify(await seller.api("tickets_mine", {})), /Internal only/);
  });
  await t.test("sessions: rotation, fixation, reset, disabled members and sign-out", async () => {
    const email = mail(), chosen = "cu=" + "a".repeat(64);
    const first = await register(email, {}, { cookie: chosen });
    assert.equal(first.status, 200, first.text);
    assert.notEqual(cookieOf(first), chosen);
    assert.match(first.headers["set-cookie"][0], /HttpOnly; SameSite=Strict/);
    const me = async (cookie) => (await send("/v1/state", { method: "GET", headers: { cookie } })).json.me?.email ?? null;
    const login = (headers) => send("/v1/login", { body: { email, password }, headers });
    const second = await login({ cookie: cookieOf(first) });
    assert.deepEqual([await me(chosen), await me(cookieOf(first)), await me(cookieOf(second))], [null, null, email]);
    const third = await login();
    await send("/v1/recover", { body: { email } });
    const token = await resetToken(email);
    const next = "another horse battery";
    assert.equal((await send("/v1/reset", { body: { token, password: next } })).status, 200);
    assert.deepEqual([await me(cookieOf(second)), await me(cookieOf(third))], [null, null], "A new password ends every session");
    assert.equal((await send("/v1/reset", { body: { token, password: next } })).status, 400, "A reset token works once");
    assert.equal((await login()).status, 401);
    const helper = await actor("supplier", "sales", seller.org);
    await one("update members set disabled=true where id=$1", helper.id);
    assert.equal(await me(helper.cookie), null);
    assert.equal((await helper.raw("crm_export", {})).status, 401);
    const out = await actor("buyer");
    assert.equal((await out.raw("logout", {})).status, 200);
    assert.equal((await out.raw("rfq", { title: "x", qty: 1 })).status, 401);
    await one("update sessions set expires=now() where digest=$1", stranger.digest);
    assert.equal((await stranger.raw("rfq", { title: "x", qty: 1 })).status, 401);
  });
  await t.test("staff: invitation tampering, required authenticator, code replay", async () => {
    const email = mail();
    await staff.admin.api("staff_invite", { email, role: "analyst" });
    const token = await fixtureToken(email, "invite"), join = (body) => send("/v1/join", { body: { token, email, password, ...body } });
    assert.equal((await join({ email: mail() })).status, 409, "The token is bound to one address");
    assert.equal((await join({ role: "admin" })).status, 200);
    assert.equal((await one("select role from members where email=$1", email)).role, "analyst", "The caller cannot choose a role");
    assert.equal((await join({})).status, 409, "The token works once");
    const login = (body) => send("/v1/login", { body: { email, password, ...body } });
    const setup = await login({});
    assert.deepEqual([setup.status, cookieOf(setup)], [401, undefined]);
    assert.doesNotMatch((await login({ password: "wrong horse battery" })).text, /Add this key/);
    const secret = decodeSecret(/code: ([A-Z2-7]+)/.exec(setup.json.error)[1]), otp = code(secret, currentStep());
    assert.equal((await login({ otp })).status, 200);
    assert.equal((await login({ otp })).status, 401, "A code works once");
    assert.equal((await login({})).status, 401);
    assert.equal((await login({ recoveryCode: "a".repeat(24) })).status, 401);
    // An account without a factor and without an open enrollment stays locked.
    await one("update mfa_factors set secret=null,pending=$2,pending_expires=now()-interval '1 minute',enroll=true where member=(select id from members where email=$1)", email, randomBytes(48));
    const late = await login({});
    assert.deepEqual([late.status, /Add this key/.test(late.text)], [401, false]);
  });
  await t.test("approvals: no self approval, no replay, no stale requester, one winner in a race", async () => {
    const target = await actor("platform", "analyst", platform), second = await actor("platform", "admin", platform);
    const ask = async (who = staff.admin, role = "auditor") => (await who.api("approval_request", { kind: "change_role", target: target.id, reason: "x", detail: { role } })).id;
    await staff.admin.api("approval_request", { kind: "change_role", target: staff.admin.id, reason: "x", detail: { role: "auditor" } }, 403);
    await staff.support.api("staff_change_role", { id: target.id, role: "admin", reason: "x" }, 403);
    let id = await ask();
    for (const who of [staff.admin, target, staff.support]) await who.api("approval_decide", { id, approve: true }, 403);
    const race = await Promise.all([staff.security, second].map((who) => who.raw("approval_decide", { id, approve: true })));
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await target.raw("overview", {})).status, 401, "A role change ends the sessions");
    await staff.security.api("approval_decide", { id, approve: true }, 409);
    id = await ask(second, "finance");
    await one("update members set disabled=true where id=$1", second.id);
    await staff.security.api("approval_decide", { id, approve: true }, 409);
    // Two administrators who remove each other at the same moment cannot leave the platform without one.
    const [a, b] = [await actor("platform", "admin", platform), await actor("platform", "admin", platform)];
    await Promise.all([a.raw("staff_disable", { id: b.id }), b.raw("staff_disable", { id: a.id })]);
    assert.equal((await one("select count(*)::int n from members where id=any($1) and not disabled", [a.id, b.id])).n, 1);
    await staff.admin.api("staff_invite", { email: mail(), role: "security" }, 409);
    await staff.admin.api("staff_invite", { email: mail(), role: "owner" }, 400);
  });
  await t.test("quotes: one winner, no stale price, no expired offer", async () => {
    const r = (await buyer.api("rfq", { title: "Race", qty: 1 })).id;
    const q1 = (await seller.api("quote", { request: r, total: 100, terms: "x", days: 5 })).id, q2 = (await rival.api("quote", { request: r, total: 90, terms: "x", days: 5 })).id;
    await rival.api("revise_quote", { request: r, total: 900, terms: "x", days: 5 });
    await buyer.api("accept", { id: q2 }, 409);
    await buyer.api("accept", { id: q2, revision: 1 }, 409);
    await one("update quotes set expires=now() where id=$1", q1);
    await buyer.api("accept", { id: q1 }, 403);
    await one("update quotes set expires=now()+interval '1 day' where id=$1", q1);
    const won = await Promise.all([buyer.raw("accept", { id: q1 }), buyer.raw("accept", { id: q2, revision: 2 }), buyer.raw("accept", { id: q1 })]);
    assert.equal(won.filter((x) => x.status === 200).length, 1);
    assert.equal((await one("select count(*)::int n from orders where request=$1", r)).n, 1);
    await rival.api("revise_quote", { request: r, total: 1, terms: "x", days: 5 }, 409);
  });
  await t.test("plans: one trial, exact price, no negative or huge numbers", async () => {
    const shop = await actor("supplier");
    const tries = await Promise.all([1, 2, 3, 4].map(() => shop.raw("trial_start", {})));
    assert.deepEqual(tries.map((r) => r.status).sort(), [200, 409, 409, 409]);
    for (const due of [0, 1, -1499, "1499", null]) assert.equal((await shop.raw("subscription_change", { plan: "Pro", due, revision: 0 })).status, 409, String(due));
    for (const plan of ["__proto__", "constructor", "Enterprise"]) assert.ok([400, 409].includes((await shop.raw("subscription_change", { plan, due: 0, revision: 0 })).status));
    const grant = { org: shop.org, kind: "listings", amount: 5, days: 30, reason: "x" };
    for (const bad of [{ amount: -1 }, { amount: 1001 }, { amount: 1e12 }, { days: 0 }, { kind: "money" }, { org: buyer.org }]) assert.ok((await staff.finance.raw("plan_grant", { ...grant, ...bad })).status >= 400);
    for (const price of [0, -1, 1.5, 2 ** 31, "5", null]) assert.equal((await shop.raw("list", { title: "x", category: "Physical", details: "x", price, minimum: 1 })).status, 400);
    const free = await actor("supplier");
    const made = await Promise.all([1, 2, 3, 4, 5].map((n) => free.raw("list", { title: "Race " + n, category: "Physical", details: "x", price: 1, minimum: 1 })));
    assert.equal(made.filter((r) => r.status === 200).length, planCatalog.Free.listings);
    const seats = await Promise.all([1, 2, 3].map(() => free.raw("invite", { email: mail() })));
    assert.equal(seats.filter((r) => r.status === 200).length, planCatalog.Free.seats - 1);
  });
  await t.test("campaigns: approved terms are fixed and spend stays inside the budget", async () => {
    const id = await propose(seller, spare, 50), version = async () => (await one("select version from campaigns where id=$1", id)).version;
    await seller.api("advance", { id, status: "approved", version: 1 }, 409);
    await seller.api("advance", { id, status: "approved", version: await version() });
    for (const set of ["fee=0", "budget=1", "proposal='x'", "channel='google'"]) await assert.rejects(direct(staff.ads, `update campaigns set ${set} where id=${id}`), /Approved terms|permission denied/);
    await staff.ads.api("advance", { id, status: "active", version: await version() });
    const entry = (kind, amount) => staff.ads.raw("ad_entry", { campaign: id, kind, amount, note: "x" });
    const spend = await Promise.all([1, 2, 3].map(() => entry("spend", 600)));
    assert.equal(spend.filter((r) => r.status === 200).length, 1);
    for (const [kind, amount] of [["refund", 601], ["refund", -5], ["spend", -5], ["spend", 0], ["adjustment", -601], ["fee", 5], ["budget", 5]]) assert.ok((await entry(kind, amount)).status >= 400, kind + amount);
    assert.equal((await one("select spend from campaigns where id=$1", id)).spend, 600);
  });
  await t.test("request keys: bound to one person, one command and one body", async () => {
    const key = randomUUID(), body = { title: "Keyed " + key, qty: 1 };
    const mate = await actor("buyer", "buyer", buyer.org);
    const { id } = await buyer.api("rfq", body, 200, key);
    assert.equal((await buyer.api("rfq", body, 200, key)).id, id);
    await buyer.api("rfq", { ...body, qty: 2 }, 409, key);
    await buyer.api("save_supplier", { id: rival.org }, 200, key);
    await buyer.api("save_product", { id: listing }, 409, key);
    assert.notEqual((await mate.api("rfq", body, 200, key)).id, id);
    await buyer.api("rfq", body, 400, "not-a-key");
  });
  await t.test("webhooks: forged, changed and foreign events", () => {
    const env = { GROWTH_PAYMENT_MODE: "razorpay_test", RZP_TEST_KEY_ID: "rzp_test_fixture", RZP_TEST_KEY_SECRET: "offline", RZP_WEBHOOK_SECRET: "synthetic", RZP_ACCOUNT_ID: "acc_fixture", RZP_PRO_PLAN_ID: "plan_a", RZP_SCALE_PLAN_ID: "plan_b" };
    const event = { entity: "event", account_id: "acc_fixture", event: "subscription.halted", created_at: 1, payload: { subscription: { entity: { id: "sub_1", plan_id: "plan_a" } } } };
    const read = (data, { secret = env.RZP_WEBHOOK_SECRET, body, ...headers } = {}) => {
      const raw = Buffer.from(JSON.stringify(data));
      return verifyWebhook(body ?? raw, { "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex"), "x-razorpay-event-id": "evt_1", ...headers }, env);
    };
    assert.equal(read(event).subscriptionId, "sub_1");
    assert.throws(() => read(event, { secret: "other" }));
    assert.throws(() => read(event, { body: Buffer.from(JSON.stringify({ ...event, created_at: 2 })) }));
    assert.throws(() => read(event, { "x-razorpay-signature": undefined }));
    assert.throws(() => read(event, { "x-razorpay-event-id": "../x" }));
    assert.throws(() => read({ ...event, account_id: "acc_other" }));
    assert.equal(read({ ...event, event: "payment.captured" }).ignored, true);
  });
  await t.test("input: SQL text, rule injection, prototype keys, markup and files", async () => {
    const nasty = `'; drop table growth.members; -- <img src=x onerror=alert(1)> $1 %`;
    const saved = await seller.api("crm_save_contact", { name: nasty });
    assert.equal((await seller.api("crm_contacts", { q: nasty })).contacts[0].id, saved.id);
    const rule = (value) => staff.engagement.raw("segment_preview", { kind: "dynamic", rule: value });
    for (const bad of [{ field: "city) or true --", op: "is", value: "x" }, { field: "city", op: "is' or true", value: "x" }, { field: "health", op: "is", value: "1 or 1=1" }, { event: "x' or true", op: "did", days: 1 }, { all: [], any: [] }, { field: "__proto__", op: "is", value: "x" }])
      assert.equal((await rule(bad)).status, 400, JSON.stringify(bad));
    assert.equal((await rule({ field: "city", op: "is", value: nasty })).json.total, 0);
    let deep = { field: "city", op: "is", value: "x" };
    for (let i = 0; i < 1000; i++) deep = { all: [deep] };
    assert.equal((await rule(deep)).status, 400);
    for (const action of ["__proto__", "constructor", "toString", "hasOwnProperty"]) assert.equal((await seller.raw(action, {})).status, 404);
    await seller.raw("crm_save_contact", {});
    await send("/v1/crm_save_contact", { raw: '{"name":"x","__proto__":{"role":"admin","isAdmin":true},"constructor":{"prototype":{"x":1}}}', headers: { cookie: seller.cookie } });
    assert.equal((await seller.raw("overview", {})).status, 403);
    assert.equal((await seller.raw("rfq", { title: "x".repeat(13000), qty: 1 })).status, 413);
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>").toString("base64");
    for (const mime of ["image/svg+xml", "text/html", "image/png", "constructor"]) assert.equal((await seller.raw("listing_image", { id: listing, mime, data: svg })).status, 400);
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    await seller.api("listing_image", { id: listing, mime: "image/png", data: png });
    const image = await send("/images/" + listing, { method: "GET" });
    assert.deepEqual([image.headers["content-type"], image.headers["x-content-type-options"]], ["image/png", "nosniff"]);
    for (const path of ["/images/..%2f..%2fpackage.json", "/..%2f..%2fbackend/growth/server.js", "/%2e%2e/%2e%2e/package.json", "/.env", "/server.js"]) assert.equal((await send(path, { method: "GET" })).status, 404, path);
    for (const text of ["=1+1", "+1", "-1", "@SUM(A1)", "\t=1", "\r=1"]) {
      assert.match(contactsCsv(["a"], [{ a: text }]).split("\r\n").slice(1).join("\r\n"), /^"?'/, JSON.stringify(text));
      assert.match(productsCsv(["a"], [[text]]).split("\r\n").slice(1).join("\r\n"), /^"?'/, JSON.stringify(text));
    }
    // A line break in an address would add a mail header.
    for (const email of ["a@b.cc\r\nBcc: x@y.zz", "a b@c.dd"]) assert.equal((await seller.raw("invite", { email })).status, 400);
  });
  await t.test("requests from another site are refused, and answers carry the security headers", async () => {
    const base = new URL(process.env.GROWTH_URL), cookie = buyer.cookie, body = { title: "Forged", qty: 1 };
    const forged = async (headers, raw) => (await send("/v1/rfq", { body, raw, headers: { cookie, ...headers } })).status;
    assert.equal(await forged({ origin: "https://evil.example.test" }), 403);
    assert.equal(await forged({ origin: "null" }), 403);
    assert.equal(await forged({ "sec-fetch-site": "cross-site" }), 403);
    assert.equal(await forged({ host: "evil.example.test" }), 403);
    assert.equal(await forged({ "x-workspace": "" , origin: base.origin }), 400);
    assert.equal(await forged({ "content-type": "text/plain" }), 400);
    assert.equal(await forged({ "content-type": "application/x-www-form-urlencoded" }, "title=Forged&qty=1"), 400);
    assert.equal((await send("/v1/rfq?title=Forged&qty=1", { method: "GET", headers: { cookie } })).status, 400);
    assert.equal((await one("select count(*)::int n from requests where title='Forged'")).n, 0);
    const state = await send("/v1/state", { method: "GET", headers: { cookie, origin: base.origin } });
    assert.equal(state.headers["access-control-allow-origin"], undefined);
    assert.equal(state.headers["cache-control"], "no-store");
    assert.equal(state.headers["x-powered-by"], undefined);
    assert.match(state.headers["content-security-policy"], /script-src 'self';/);
    assert.match(state.headers["content-security-policy"], /frame-ancestors 'self'/);
    const broken = await send("/v1/login", { raw: "{" });
    assert.deepEqual([broken.status, broken.json], [400, { error: "Could not process request" }]);
    assert.equal((await send("/jobs/run", { headers: { authorization: "Bearer x" } })).status, 404);
  });
  await t.test("the browser bundle has no source maps, settings or demo accounts", async () => {
    const root = new URL("../../growth/dist/", import.meta.url);
    const files = (await readdir(root, { recursive: true })).filter((name) => /\.(js|css|html|map|json|txt)$/.test(name));
    assert.ok(files.length > 3);
    assert.deepEqual(files.filter((name) => name.endsWith(".map")), []);
    for (const name of files) assert.doesNotMatch(await readFile(new URL(name, root), "utf8"), /sourceMappingURL=|VITE_[A-Z]|DEMO_PASSWORD|GROWTH_[A-Z]+_(SECRET|PASSWORD)|rzp_(live|test)_|postgres(ql)?:\/\/|(admin|owner|vendor|procurement)@example\.test/, name);
  });

  await t.test("sign-in stops after 40 tries a minute, and a forwarded address does not reset it", async () => {
    const server = await secondServer();
    try {
      const tries = [];
      for (let n = 0; n < 41; n++) tries.push((await send("/v1/login", { base: server.url, body: { email: "nobody@example.test", password } })).status);
      assert.deepEqual([tries.filter((s) => s === 401).length, tries[40]], [40, 429]);
      for (const path of ["/v1/LOGIN", "/v1/login/", "/V1/login", "/v1/mfa_disable"]) assert.equal((await send(path, { base: server.url, body: {}, headers: { "x-forwarded-for": "203.0.113.9" } })).status, 429, path);
    } finally {
      await server.stop();
    }
  });

  // Open findings. The number is the finding in the audit.
  await t.test("SEC-01 an encoded path uses the same sign-in limit", { todo: "SEC-01" }, async () => {
    const server = await secondServer();
    try {
      const statuses = [];
      for (let n = 0; n < 45; n++) statuses.push((await send("/v1/%6Cogin", { base: server.url, body: { email: "nobody@example.test", password } })).status);
      assert.ok(statuses.includes(429), "45 password guesses were all answered");
    } finally {
      await server.stop();
    }
  });
  await t.test("SEC-02 prepaid months are part of an upgrade price", { todo: "SEC-02" }, async () => {
    const shop = await actor("supplier");
    let paid = 0;
    const pay = async (action, body) => {
      const { id } = await shop.api(action, { ...body, revision: (await orgRow(shop.org)).revision });
      paid += (await one("select amount from payments where id=$1", id)).amount;
    };
    await pay("subscription_change", { plan: "Pro", due: planCatalog.Pro.monthly });
    for (let i = 0; i < 11; i++) await pay("subscription_renew", { outcome: "paid" });
    const { due } = await shop.api("subscription_preview", { plan: "Scale" });
    await pay("subscription_change", { plan: "Scale", due });
    const { plan, ends } = await orgRow(shop.org), months = Math.floor((ends - Date.now()) / 86400000 / 30);
    assert.equal(plan, "Scale");
    assert.ok(paid >= months * planCatalog.Scale.monthly, `${months} months of Scale for ${paid} instead of ${months * planCatalog.Scale.monthly}`);
  });
  await t.test("SEC-03 one address cannot be flooded with messages", { todo: "SEC-03" }, async () => {
    const email = mail(), cookie = cookieOf(await register(email));
    for (let i = 0; i < 5; i++) await send("/v1/resend", { body: {}, headers: { cookie } });
    const target = mail(), shop = await actor("supplier");
    for (let i = 0; i < 5; i++) {
      await shop.raw("invite", { email: target });
      const open = await one("select id from invitations where email=$1 and revoked is null", target);
      if (open) await shop.raw("revoke", { id: open.id });
    }
    await new Promise((done) => setTimeout(done, 2500));
    const count = {};
    for (const file of await readdir(process.env.GROWTH_MAILBOX))
      if (file.endsWith(".json")) {
        const { email: to } = JSON.parse(await readFile(process.env.GROWTH_MAILBOX + "/" + file, "utf8"));
        count[to] = (count[to] ?? 0) + 1;
      }
    assert.ok(count[email] <= 2 && count[target] <= 2, `${count[email]} confirmations and ${count[target]} invitations`);
  });
  await t.test("SEC-04 the customer must name the campaign version it approves", { todo: "SEC-04" }, async () => {
    const id = await propose(rival, (await list(rival)).id, 10);
    await rival.api("advance", { id, status: "requested", reason: "Too high", version: 2 });
    await staff.ads.api("advance", { id, status: "proposed", proposal: "Second offer", fee: 999999, version: 3 });
    assert.equal((await rival.raw("advance", { id, status: "approved" })).status, 409);
  });
  await t.test("SEC-05 a hidden product cannot come back under the same title", { todo: "SEC-05" }, async () => {
    const shop = await actor("supplier"), { id } = await list(shop, "Forbidden product");
    await staff.marketplace.api("moderate", { id });
    await shop.api("catalog_restore", { id }, 409);
    await shop.api("remove_listing", { id });
    assert.ok((await shop.raw("list", { title: "Forbidden product", category: "Physical", details: "x", price: 1, minimum: 1 })).status >= 400);
  });
  await t.test("SEC-06 a quotation does not confirm a guessed address of the buyer", { todo: "SEC-06" }, async () => {
    const shop = await actor("supplier"), target = await actor("buyer");
    const guess = await shop.api("crm_save_contact", { name: "Guess", email: target.email });
    const r = await target.api("rfq", { title: "Oracle", qty: 1 });
    await shop.api("quote", { request: r.id, total: 1, terms: "x", days: 1 });
    const found = (await shop.api("crm_contacts", {})).contacts.find((c) => c.id === guess.id);
    assert.deepEqual([found.partner, found.deals], [null, 0], "The buyer never shared this address");
  });
  await t.test("SEC-07 registration does not tell which addresses exist", { todo: "SEC-07" }, async () => {
    assert.equal((await register(buyer.email)).status, (await register(mail())).status);
  });
  await t.test("SEC-08 the engagement role does not read ticket subjects", { todo: "SEC-08" }, async () => {
    await staff.engagement.api("support_queue", {}, 403);
    assert.doesNotMatch(JSON.stringify(await staff.engagement.api("customer_detail", { id: seller.org })), /Private ticket/);
  });
  await t.test("SEC-09 a failed renewal does not lengthen a trial", { todo: "SEC-09" }, async () => {
    const shop = await actor("supplier");
    await shop.api("trial_start", {});
    await shop.raw("billing", { plan: "Pro", revision: 0, simulateFailure: true });
    assert.equal((await orgRow(shop.org)).grace_until, null);
  });
  await t.test("SEC-10 a quotation of a suspended supplier cannot be accepted", { todo: "SEC-10" }, async () => {
    const shop = await actor("supplier"), r = await buyer.api("rfq", { title: "Suspended", qty: 1 });
    const { id } = await shop.api("quote", { request: r.id, total: 1, terms: "x", days: 5 });
    await staff.admin.api("suspend", { id: shop.org });
    assert.ok((await buyer.raw("accept", { id })).status >= 400);
  });
  await t.test("SEC-11 an approved request has an effect", { todo: "SEC-11" }, async () => {
    const { id } = await staff.engagement.api("journey_clone", { id: (await one("select min(id) id from journeys")).id });
    const asked = await staff.engagement.api("approval_request", { kind: "publish_journey", target: id, reason: "Ready" });
    await staff.security.api("approval_decide", { id: asked.id, approve: true });
    await staff.engagement.api("journey_publish", { id, revision: 1 });
  });
  await t.test("SEC-12 the database refuses rows that skip the campaign and verification steps", { todo: "SEC-12" }, async () => {
    const refused = (who, sql, ...args) => direct(who, sql, ...args).then((r) => r.rowCount === 0, () => true);
    const offer = await propose(seller, listing), waiting = await actor("buyer");
    await one("update organizations set status='pending' where id=$1", waiting.org);
    await one("insert into reviews(org,evidence) values($1,'x')", waiting.org);
    const results = {
      "insert an active campaign": await refused(seller, "insert into campaigns(org,listing,objective,audience,budget,days,status,started) values($1,$2,'x','x',1,90,'active',now())", seller.org, spare),
      "approve with a changed fee": await refused(seller, "update campaigns set status='approved',fee=0 where id=$1", offer),
      "confirm the own review": await refused(waiting, "update reviews set confirmed=now() where org=$1", waiting.org),
    };
    assert.deepEqual(Object.entries(results).filter(([, ok]) => !ok).map(([name]) => name), []);
  });
  await t.test("SEC-13 a failing cast in a view shows no foreign row", { todo: "SEC-13" }, async () => {
    const error = await direct(stranger, "select 1 from listing_labels where title::int=1").catch((e) => e);
    assert.doesNotMatch(error.message ?? "", /invalid input syntax/);
  });
  await t.test("SEC-14 a stored answer is not replayed after the permission is gone", { todo: "SEC-14" }, async () => {
    const helper = await actor("platform", "support", platform), key = randomUUID();
    await helper.api("customer_detail", { id: seller.org }, 200, key);
    await one("update members set role='analyst' where id=$1", helper.id);
    await helper.api("customer_detail", { id: seller.org }, 403);
    await helper.api("customer_detail", { id: seller.org }, 403, key);
  });
  await t.test("SEC-15 a returning colleague needs a free seat", { todo: "SEC-15" }, async () => {
    const shop = await actor("supplier"), email = mail(), revision = async () => (await orgRow(shop.org)).revision;
    await shop.api("subscription_change", { plan: "Pro", due: planCatalog.Pro.monthly, revision: await revision() });
    const join = async (used) => (await send("/v1/join", { body: { token: (join.last = await fixtureToken(email, "invite", used)), email, password } })).status;
    await shop.api("invite", { email });
    assert.equal(await join(), 200);
    await shop.api("revoke", { id: (await one("select id from invitations where email=$1", email)).id });
    await actor("supplier", "sales", shop.org);
    await shop.api("invite", { email });
    await one("update organizations set ends=now()-interval '9 days' where id=$1", shop.org);
    assert.equal(await join(join.last), 409, "Two seats, two people, and a third joined");
  });
  await t.test("SEC-16 one administrator cannot create the second person for an advertising check", { todo: "SEC-16" }, async () => {
    await staff.admin.api("staff_invite", { email: mail(), role: "ads" }, 409);
  });
});
