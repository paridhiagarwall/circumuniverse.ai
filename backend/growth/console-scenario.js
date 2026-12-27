import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import pg from "pg";
import { pagesFor } from "../../growth/route.js";
import { access, approvalKinds, console_ } from "./console.js";
import { actor as fixtureActor, admin, all, one, randomUUID } from "./client-fixture.js";
import { code, currentStep, decodeSecret } from "./totp.js";
const roles = ["admin", "finance", "marketplace", "verifier", "ads", "support", "success", "engagement", "analyst", "security", "auditor"];
const runtime = new pg.Pool({ user: "growth_runtime", options: "-c search_path=growth" });
test.after(() => Promise.all([admin.end(), runtime.end()]));
// Adds raw(), which returns only the HTTP status. The matrix expects many different ones.
async function actor(...args) {
  const who = await fixtureActor(...args), token = randomBytes(32).toString("hex");
  await one("insert into sessions(digest,member) values($1,$2)", createHash("sha256").update(token).digest("hex"), who.id);
  const raw = async (action, body) => {
    const res = await fetch(process.env.GROWTH_URL + "/v1/" + action, { method: "POST", headers: { cookie: "cu=" + token, "X-Workspace": "growth", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    await res.arrayBuffer();
    return res.status;
  };
  return { ...who, raw };
}
// The API limit counts requests per address, not per session. A second server process has its own counter,
// so the large matrix runs there. The limit itself stays unchanged and has its own test.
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
async function onSecondServer(work) {
  const main = process.env.GROWTH_URL, second = await secondServer();
  process.env.GROWTH_URL = second.url;
  try {
    await work();
  } finally {
    process.env.GROWTH_URL = main;
    await second.stop();
  }
}
// Runs SQL as the application role inside a member's session, then rolls back.
async function direct(member, sql, ...args) {
  const digest = randomUUID(), db = await runtime.connect();
  await one("insert into sessions(digest,member) values($1,$2)", digest, member.id);
  try {
    await db.query("begin");
    await db.query("select set_config('growth.digest',$1,true)", [digest]);
    return (await db.query(sql, args)).rows;
  } finally {
    await db.query("rollback");
    db.release();
    await one("delete from sessions where digest=$1", digest);
  }
}
const denied = (member, sql, ...args) => assert.rejects(direct(member, sql, ...args), { code: "42501" }, sql);
const business = async (kind = "supplier") => (await actor(kind)).org;
const statusOf = async (org) => (await one("select status from organizations where id=$1", org)).status;

test("administration", async (t) => {
  const platform = (await one("insert into organizations(name,city,kind,status) values($1,'Pune','platform','verified') returning id", "Platform " + randomUUID())).id;
  const staff = {};
  for (const role of roles) staff[role] = await actor("platform", role, platform);
  const owner = await actor("supplier"), buyer = await actor("buyer"), rival = await actor("supplier");
  const everyone = { ...staff, owner, buyer };
  const grants = await all("select role,permission from role_permissions order by role,permission");
  const holds = (role, permission) => grants.some((g) => g.role === role && g.permission === permission);

  await t.test("permission matrix: every command for every role", async () => {
    assert.deepEqual(Object.keys(access).sort(), Object.keys(console_).sort());
    let used = 0;
    await onSecondServer(async () => {
      for (const [role, who] of Object.entries(everyone))
        for (const [command, need] of Object.entries(access)) {
          const customer = ["owner", "buyer"].includes(role);
          const ok = need === "member" || (need === "staff" && !customer) || (["customer", "owner"].includes(need) && customer) || (!customer && holds(role, need));
          const res = await who.raw(command, {});
          // An empty body passes the permission check first, then may fail on a missing field or a missing record.
          if (ok) assert.ok([200, 400, 409].includes(res), `${role} may use ${command}, got ${res}`);
          else assert.equal(res, 403, `${role} must not use ${command}`);
          used++;
        }
      // Other members share the counter, so a new session does not reset it.
      let status;
      while (used <= 500 && (status = await [owner, buyer, rival][used % 3].raw("flags_mine", {})) === 200) used++;
      assert.deepEqual([used, status, await staff.admin.raw("overview", {})], [500, 429, 429]);
    });
    assert.equal(await staff.admin.raw("overview", {}), 200);
  });
  await t.test("permission matrix: approval kinds and older staff commands", async () => {
    await onSecondServer(async () => {
      for (const [role, who] of Object.entries(everyone)) {
        const customer = ["owner", "buyer"].includes(role);
        for (const [kind, need] of Object.entries(approvalKinds))
          assert.equal(await who.raw("approval_request", { kind }), !customer && holds(role, need) ? 400 : 403, `${role} ${kind}`);
        const older = { verify: "businesses.verify", reject: "businesses.verify", moderate: "listings.moderate" };
        for (const [command, need] of Object.entries(older))
          assert.equal(await who.raw(command, {}), !customer && holds(role, need) ? 400 : 403, `${role} ${command}`);
        for (const command of ["suspend", "restore", "refund_decide"]) assert.equal(await who.raw(command, {}), role === "admin" ? 400 : 403, `${role} ${command}`);
      }
    });
  });
  await t.test("the published matrix matches role_permissions", async () => {
    const file = new URL("../../docs/security/ADMIN_PERMISSION_MATRIX.csv", import.meta.url);
    const extra = { "businesses.verify": ["verify", "reject"], "listings.moderate": ["moderate"] };
    const commands = (role, permission) => [
      ...Object.keys(access).filter((name) => access[name] === permission),
      ...Object.keys(approvalKinds).filter((kind) => approvalKinds[kind] === permission).map((kind) => `approval_request:${kind}`),
      ...(extra[permission] ?? []),
      ...(permission === "accounts.suspend" && role === "admin" ? ["suspend", "restore"] : []),
      ...(permission === "billing.decide" && role === "admin" ? ["refund_decide"] : []),
      ...(permission === "ads.manage" && role === "ads" ? ["advance"] : []),
    ];
    const csv = ["role,permission,commands", ...grants.map((g) => `${g.role},${g.permission},${commands(g.role, g.permission).join(" ")}`)].join("\n") + "\n";
    if (process.env.UPDATE_MATRIX === "1") await writeFile(file, csv);
    assert.equal(await readFile(file, "utf8"), csv, "Run this test with UPDATE_MATRIX=1 to write the new matrix");
  });
  await t.test("staff with a permission can do the work, and only that work", async () => {
    const applicant = await actor("supplier"), refused = await actor("supplier");
    for (const org of [applicant.org, refused.org]) {
      await one("update organizations set status='pending' where id=$1", org);
      await one("insert into reviews(org,evidence,confirmed) values($1,'REG-1',now())", org);
    }
    await staff.verifier.api("verify", { id: applicant.org, version: 1 });
    await staff.verifier.api("reject", { id: refused.org, version: 1, reason: "Unreadable" });
    assert.deepEqual([await statusOf(applicant.org), await statusOf(refused.org)], ["verified", "rejected"]);
    const { id } = await owner.api("list", { title: "Item " + randomUUID().slice(0, 8), category: "Physical", details: "Demo", price: 10, minimum: 1 });
    await denied(staff.marketplace, "update listings set title='Changed' where id=$1", id);
    await denied(staff.marketplace, "update listings set visible=true where id=$1", id);
    await staff.marketplace.api("moderate", { id, reason: "Test" });
    assert.equal((await one("select visible from listings where id=$1", id)).visible, false);
    await denied(staff.verifier, "update organizations set bio='Changed' where id=$1", owner.org);
    await denied(staff.verifier, "update organizations set status='suspended' where id=$1", owner.org);
    const seen = (who) => who.api("state");
    assert.equal((await seen(staff.verifier)).organizations.find((o) => o.id === refused.org).evidence, "REG-1");
    const limited = (await seen(staff.support)).organizations.find((o) => o.id === refused.org);
    assert.deepEqual([limited.name.startsWith("supplier"), limited.evidence], [true, null]);
    const [auditor, analyst] = [await seen(staff.auditor), await seen(staff.analyst)];
    assert.ok(auditor.events.length > 0);
    assert.deepEqual([analyst.events, analyst.organizations, analyst.payments], [[], [], []]);
  });
  await t.test("accounts mask emails, page results and record each view", async () => {
    const name = (await one("select name from organizations where id=$1", owner.org)).name;
    const find = async (who) => (await who.api("accounts_search", { q: name.toUpperCase(), kind: "supplier", status: "verified", city: "pune" })).accounts;
    assert.equal((await find(staff.support))[0].email, owner.email);
    assert.equal((await find(staff.verifier))[0].email, owner.email[0] + "***@example.test");
    assert.equal((await staff.support.api("accounts_search", { q: name, kind: "buyer" })).accounts.length, 0);
    const views = async () => (await one("select count(*)::int n from events where action='account_viewed' and actor=$1 and target=$2", staff.verifier.id, owner.org)).n;
    const detail = await staff.verifier.api("account_detail", { id: owner.org });
    assert.equal(await views(), 1);
    assert.deepEqual([detail.members[0].email, detail.plan.name, detail.counts.listings], [owner.email[0] + "***@example.test", "Free", 0]);
    assert.ok(detail.events.some((e) => e.action === "product_created"));
    await staff.verifier.api("account_detail", { id: platform }, 404);
    for (let i = 0; i < 26; i++) await one("insert into organizations(name,city,kind) values($1,'Paging','buyer')", "Paging " + randomUUID());
    const first = await staff.support.api("accounts_search", { city: "Paging" }), second = await staff.support.api("accounts_search", { city: "Paging", page: 1 });
    assert.deepEqual([first.accounts.length, first.more, second.accounts.length, second.more], [25, true, 1, false]);
  });
  await t.test("two people suspend and restore a business", async () => {
    const org = await business(), request = { kind: "suspend_business", target: org, reason: "Fraud report" };
    const { id } = await staff.security.api("approval_request", request);
    await staff.security.api("approval_request", request, 409);
    await staff.security.api("approval_decide", { id, approve: true }, 403);
    assert.equal(await statusOf(org), "verified");
    await staff.finance.api("approval_decide", { id, approve: false }, 400);
    // Two decisions at the same time: one wins.
    const results = await Promise.all([staff.finance.raw("approval_decide", { id, approve: true }), staff.admin.raw("approval_decide", { id, approve: true })]);
    assert.deepEqual(results.sort(), [200, 409]);
    assert.equal(await statusOf(org), "suspended");
    assert.equal((await one("select count(*)::int n from events where action='business_suspended' and target=$1", org)).n, 1);
    const back = await staff.admin.api("approval_request", { ...request, kind: "restore_business" });
    await staff.security.api("approval_decide", { id: back.id, approve: true });
    assert.equal(await statusOf(org), "verified");
    // The business changed after the request, so the approval cannot run and stays open for a rejection.
    const stale = await staff.security.api("approval_request", request);
    await staff.admin.api("suspend", { id: org, reason: "Test" });
    await staff.finance.api("approval_decide", { id: stale.id, approve: true }, 409);
    await staff.finance.api("approval_decide", { id: stale.id, approve: false, note: "Already done" });
    const late = await staff.security.api("approval_request", { ...request, kind: "restore_business" });
    await one("update approvals set expires=now()-interval '1 second' where id=$1", late.id);
    await staff.finance.api("approval_decide", { id: late.id, approve: true }, 409);
    assert.equal((await staff.security.api("approvals_list", {})).approvals.find((a) => a.id === late.id).state, "expired");
    await staff.security.api("approval_request", { ...request, kind: "restore_business" });
  });
  await t.test("role changes need approval and end the member's sessions", async () => {
    const member = await actor("platform", "analyst", platform), body = { id: member.id, role: "support", reason: "New team" };
    await staff.admin.api("staff_change_role", { ...body, id: staff.admin.id }, 403);
    await staff.admin.api("staff_change_role", { ...body, role: "owner" }, 400);
    await staff.admin.api("staff_change_role", { ...body, id: owner.id }, 409);
    const { id } = await staff.admin.api("staff_change_role", body);
    assert.equal((await one("select role from members where id=$1", member.id)).role, "analyst");
    await staff.security.api("approval_decide", { id, approve: true });
    assert.equal((await one("select role from members where id=$1", member.id)).role, "support");
    assert.equal(await member.raw("flags_mine", {}), 401);
    // The person whose role changes cannot approve it.
    const own = await staff.admin.api("staff_change_role", { id: staff.finance.id, role: "security", reason: "Move" });
    await staff.finance.api("approval_decide", { id: own.id, approve: true }, 403);
    await staff.security.api("approval_decide", { id: own.id, approve: false, note: "No" });
    // A requester who lost access cannot have a request approved.
    const second = await actor("platform", "admin", platform);
    const orphan = await second.api("staff_change_role", { id: member.id, role: "ads", reason: "Move" });
    await staff.admin.api("staff_disable", { id: second.id });
    assert.equal(await second.raw("flags_mine", {}), 401);
    await staff.security.api("approval_decide", { id: orphan.id, approve: true }, 409);
  });
  await t.test("the last administrator stays", async () => {
    await staff.admin.api("staff_disable", { id: staff.admin.id }, 403);
    const other = await actor("platform", "admin", platform);
    const { id } = await other.api("staff_change_role", { id: staff.admin.id, role: "auditor", reason: "Move" });
    // The requester leaves the role, then returns, so only the last-administrator rule can refuse.
    await one("update members set role='auditor' where id=$1", other.id);
    await one("insert into role_permissions values('auditor','staff.manage')");
    try {
      const refused = await staff.security.api("approval_decide", { id, approve: true }, 409);
      assert.equal(refused.error, "Keep at least one administrator");
      assert.equal((await other.api("staff_disable", { id: staff.admin.id }, 409)).error, "Keep at least one administrator");
    } finally {
      await one("delete from role_permissions where role='auditor' and permission='staff.manage'");
    }
    // Two administrators who disable each other at once cannot both succeed.
    const x = await actor("platform", "admin"), z = await actor("platform", "admin", x.org);
    const both = await Promise.all([x.raw("staff_disable", { id: z.id }), z.raw("staff_disable", { id: x.id })]);
    assert.equal(both.filter((status) => status === 200).length, 1, both.join());
    assert.equal((await one("select count(*)::int n from members where org=$1 and role='admin' and not disabled", x.org)).n, 1);
  });
  await t.test("an invited colleague joins with the role and must set up MFA first", async () => {
    const email = randomUUID() + "@example.test", password = randomBytes(12).toString("hex");
    await staff.admin.api("staff_invite", { email, role: "owner" }, 400);
    await staff.admin.api("staff_invite", { email: buyer.email, role: "support" }, 409);
    await staff.admin.api("staff_invite", { email, role: "support" });
    await staff.admin.api("staff_invite", { email, role: "support" }, 409);
    let token;
    for (let i = 0; i < 100 && !token; i++) {
      for (const name of (await readdir(process.env.GROWTH_MAILBOX)).filter((n) => n.startsWith("outbox-"))) {
        const mail = JSON.parse(await readFile(join(process.env.GROWTH_MAILBOX, name), "utf8"));
        if (mail.email === email && mail.purpose === "invite") token = mail.token;
      }
      if (!token) await new Promise((done) => setTimeout(done, 100));
    }
    const visitor = (action, body) => fetch(process.env.GROWTH_URL + "/v1/" + action, { method: "POST", headers: { "X-Workspace": "growth", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal((await visitor("join", { email, token, password })).status, 200);
    const asked = await visitor("login", { email, password });
    const { error } = await asked.json();
    assert.equal(asked.status, 401);
    assert.equal(asked.headers.get("set-cookie"), null);
    const secret = decodeSecret(error.match(/[A-Z2-7]{32}$/)[0]);
    assert.equal((await visitor("login", { email, password: password + "x" })).status, 401);
    const signedIn = await visitor("login", { email, password, otp: code(secret, currentStep()) });
    assert.equal(signedIn.status, 200);
    const again = await visitor("login", { email, password });
    assert.equal((await again.json()).error, "Invalid or expired authentication factor");
    const joined = await one("select id,role,org from members where email=$1", email);
    assert.deepEqual([joined.role, joined.org], ["support", platform]);
    const listed = (await staff.admin.api("staff_list", {})).staff.find((m) => m.id === joined.id);
    assert.deepEqual([listed.mfa, listed.disabled], [true, false]);
    // A platform account that did not come from an invitation stays locked without a factor.
    const bare = await actor("platform", "support", platform);
    await one("update members set hash=(select hash from members where id=$2) where id=$1", bare.id, joined.id);
    const locked = await visitor("login", { email: bare.email, password });
    assert.deepEqual([locked.status, (await locked.json()).error], [401, "Invalid or expired authentication factor"]);
    const extra = await staff.admin.api("staff_invite", { email: randomUUID() + "@example.test", role: "ads" });
    await staff.admin.api("staff_uninvite", { id: extra.id });
    await staff.admin.api("staff_uninvite", { id: extra.id }, 409);
    // A business owner cannot turn a sales invitation into a staff role.
    await denied(owner, "insert into invitations(org,email,digest,expires,role) values($1,'x@example.test','x',now()+interval '1 hour','admin')", owner.org);
    await one("insert into invitations(org,email,digest,expires,role) values($1,$2,$3,now()+interval '1 hour','admin')", owner.org, "s" + email, createHash("sha256").update("known").digest("hex"));
    assert.equal((await visitor("join", { email: "s" + email, token: "known", password })).status, 200);
    assert.equal((await one("select role from members where email=$1", "s" + email)).role, "sales");
  });
  await t.test("a role that can approve or manage staff needs a second person", async () => {
    const email = randomUUID() + "@example.test", invite = { email, role: "security" };
    const ask = { kind: "invite_staff", detail: { email: email.toUpperCase(), role: "security" }, reason: "New colleague" };
    for (const role of ["admin", "finance", "security"])
      assert.match((await staff.admin.api("staff_invite", { email, role }, 409)).error, /needs approval from a second person/);
    await staff.admin.api("approval_request", { ...ask, detail: { email, role: "support" } }, 409);
    await staff.admin.api("approval_request", { ...ask, detail: { email: "nope", role: "security" } }, 400);
    await staff.finance.api("approval_request", ask, 403);
    const { id } = await staff.admin.api("approval_request", ask);
    await staff.admin.api("staff_invite", invite, 409);
    await staff.admin.api("approval_decide", { id, approve: true }, 403);
    await staff.finance.api("approval_decide", { id, approve: true });
    assert.deepEqual((await staff.admin.api("staff_list", {})).approved, [{ id, ...invite }]);
    // The approval fits only this requester, email and role.
    const second = await actor("platform", "admin", platform);
    await second.api("staff_invite", invite, 409);
    await staff.admin.api("staff_invite", { email, role: "admin" }, 409);
    await staff.admin.api("staff_invite", { ...invite, email: "x" + email }, 409);
    await one("update approvals set decided=now()-interval '8 days' where id=$1", id);
    await staff.admin.api("staff_invite", invite, 409);
    await one("update approvals set decided=now() where id=$1", id);
    const sent = await staff.admin.api("staff_invite", invite);
    // One approval, one invitation.
    await staff.admin.api("staff_uninvite", { id: sent.id });
    await staff.admin.api("staff_invite", invite, 409);
    const rejected = await staff.admin.api("approval_request", ask);
    await staff.finance.api("approval_decide", { id: rejected.id, approve: false, note: "No" });
    await staff.admin.api("staff_invite", invite, 409);
    await staff.admin.api("staff_disable", { id: second.id });
    // A platform with one decider can still add the second one, with its own audit event.
    const founder = await actor("platform", "admin"), first = await founder.api("staff_invite", { email: "first" + email, role: "security" });
    const direct = async (target) => (await one("select count(*)::int n from events where action='staff_invited_without_approval' and target=$1", target)).n;
    assert.deepEqual([await direct(first.id), await direct(sent.id)], [1, 0]);
    const other = await actor("platform", "finance", founder.org);
    await founder.api("staff_invite", { email: "next" + email, role: "security" }, 409);
    // Removing the other decider does not open the direct path at once.
    await founder.api("staff_disable", { id: other.id });
    await founder.api("staff_invite", { email: "next" + email, role: "security" }, 409);
  });
  await t.test("customers in every status reach Help, and requesters reach Approvals", async () => {
    const customer = await actor("supplier");
    for (const status of ["pending", "rejected", "suspended"]) {
      await one("update organizations set status=$2 where id=$1", customer.org, status);
      const { me } = await customer.api("state");
      assert.ok(pagesFor(me).includes("Help") && !pagesFor(me).includes("Approvals"), status);
      await customer.api("ticket_open", { subject: status, body: "Help" });
    }
    assert.equal((await customer.api("tickets_mine", {})).tickets.length, 3);
    assert.ok(!pagesFor(null).includes("Help"));
    for (const role of roles) {
      const requests = Object.values(approvalKinds).some((need) => holds(role, need)) || holds(role, "approvals.decide");
      const pages = pagesFor((await staff[role].api("state")).me);
      assert.deepEqual([pages.includes("Approvals"), pages.includes("Help")], [requests, false], role);
    }
  });
  await t.test("support: customers never see notes or other tickets", async () => {
    const { id } = await buyer.api("ticket_open", { subject: "Invoice", body: "Where is it?" });
    await staff.support.api("ticket_note", { id, body: "Internal: check billing" });
    let [ticket] = (await buyer.api("tickets_mine", {})).tickets;
    assert.deepEqual([ticket.status, ticket.messages.map((m) => m.body)], ["open", ["Where is it?"]]);
    await staff.support.api("ticket_answer", { id, body: "In Membership" });
    [ticket] = (await buyer.api("tickets_mine", {})).tickets;
    assert.deepEqual([ticket.status, ticket.messages.map((m) => [m.staff, m.mine])], ["answered", [[false, true], [true, false]]]);
    assert.equal((await owner.api("tickets_mine", {})).tickets.length, 0);
    await owner.api("ticket_reply", { id, body: "Not mine" }, 404);
    assert.equal((await direct(buyer, "select 1 from ticket_messages where internal")).length, 0);
    await denied(buyer, "insert into ticket_messages(ticket,org,author,staff,internal,body) values($1,$2,$3,true,false,'Fake')", id, buyer.org, buyer.id);
    assert.equal((await direct(buyer, "update tickets set status='closed' where id=$1 returning id", id)).length, 0);
    await staff.support.api("ticket_assign", { id, member: staff.finance.id }, 409);
    await staff.support.api("ticket_assign", { id, member: staff.success.id });
    await staff.support.api("ticket_priority", { id, priority: "urgent" });
    const queue = await staff.success.api("support_queue", { mine: true });
    assert.deepEqual(queue.tickets.map((q) => [q.id, q.priority]), [[id, "urgent"]]);
    assert.equal((await staff.support.api("ticket_view", { id })).ticket.email, buyer.email);
    assert.equal((await staff.marketplace.api("ticket_view", { id })).ticket.email, buyer.email[0] + "***@example.test");
    await staff.support.api("ticket_close", { id });
    await staff.support.api("ticket_answer", { id, body: "Late" }, 409);
    await buyer.api("ticket_reply", { id, body: "Still missing" });
    assert.equal((await one("select status from tickets where id=$1", id)).status, "open");
  });
  await t.test("feature flags follow their targets", async () => {
    const key = "test_" + randomUUID().slice(0, 8), base = { key, description: "Test", enabled: true, percentage: 0 };
    const on = async (who) => (await who.api("flags_mine", {})).flags.includes(key);
    let flag = await staff.security.api("flag_save", { ...base, organizations: [owner.org] });
    await staff.security.api("flag_save", base, 409);
    assert.deepEqual([await on(owner), await on(rival)], [true, false]);
    const save = async (change) => { flag = await staff.admin.api("flag_save", { ...base, id: flag.id, version: flag.version, ...change }); };
    await save({ percentage: 100, roles: ["buyer"] });
    assert.deepEqual([await on(owner), await on(buyer)], [false, true]);
    await save({ percentage: 100, environments: ["production"] });
    assert.equal(await on(buyer), false);
    await save({ percentage: 50 });
    const first = await on(buyer);
    assert.equal(await on(buyer), first);
    await staff.admin.api("flag_save", { ...base, id: flag.id, version: 1 }, 409);
    await save({ percentage: 100, emergency_off: true });
    assert.equal(await on(buyer), false);
    assert.deepEqual((await all("select action from events where action like 'flag%' and target=$1 order by id", flag.id)).map((e) => e.action), ["flag_created", "flag_changed", "flag_changed", "flag_changed", "flag_emergency_off"]);
    // The stable share of a 30% rollout is close to 30% of many organizations.
    const share = (await one("select count(*)::int n from generate_series(1,10000) org where ('x'||substr(md5('sample:'||org),1,8))::bit(32)::bigint%100<30")).n;
    assert.ok(share > 2700 && share < 3300, String(share));
  });
  await t.test("overview and system health report stored rows", async () => {
    const before = await staff.finance.api("overview", {});
    await one("update organizations set plan='Pro',ends=now()+interval '10 days' where id=$1", rival.org);
    const after = await staff.finance.api("overview", {});
    assert.deepEqual([after.active_paid_plans - before.active_paid_plans, after.mrr_contracted - before.mrr_contracted], [1, 1499]);
    assert.equal(after.organizations.reduce((n, o) => n + o.total, 0), (await one("select count(*)::int n from organizations where kind<>'platform'")).n);
    assert.equal("mrr_contracted" in (await staff.support.api("overview", {})), false);
    await one("insert into provider_events(id,body_hash,event,subscription_id,created_at,state) values($1,$2,'subscription.charged','sub_test',now(),'failed')", randomUUID(), randomBytes(32).toString("hex"));
    const health = await staff.security.api("system_health", {});
    assert.equal(health.provider_events.failed, 1);
    assert.equal(typeof health.outbox.waiting, "number");
    assert.ok(Array.isArray(health.jobs));
  });
  await t.test("refund decisions run through finance or approval", async () => {
    const intent = randomUUID(), payment = "pay_" + randomBytes(8).toString("hex");
    await one("insert into provider_intents(id,org,plan,client_key,provider_plan_id,state,review_required) values($1,$2,'Pro',$3,'plan_x','ready',true)", intent, rival.org, randomUUID());
    await one("insert into provider_settlements(payment_id,intent,amountminor,currency,period_end) select $1,$2,149900,'INR',ends from organizations where id=$3", payment, intent, rival.org);
    await one("insert into provider_refunds(payment_id,intent,paidminor,refundedminor) values($1,$2,149900,149900)", payment, intent);
    assert.equal((await staff.finance.api("approvals_list", {})).refunds[0].payment, payment);
    assert.equal((await staff.security.api("approvals_list", {})).refunds.length, 0);
    const { id } = await staff.finance.api("approval_request", { kind: "refund_decision", detail: { payment, decision: "ended" }, reason: "Refunded in full" });
    await staff.security.api("approval_decide", { id, approve: true });
    assert.deepEqual(await one("select state,reviewer from provider_refunds where payment_id=$1", payment), { state: "ended", reviewer: staff.security.id });
    assert.equal((await one("select plan from organizations where id=$1", rival.org)).plan, "Free");
    await staff.finance.api("refund_decide", { payment, decision: "kept", note: "Again" }, 403);
    await denied(staff.finance, "select decide_refund($1,'kept','x')", payment);
    await staff.admin.api("refund_decide", { payment, decision: "kept", note: "Again" }, 409);
  });
  await t.test("other modules can read an approval that they own", async () => {
    const { id: listing } = await owner.api("list", { title: "Ad " + randomUUID().slice(0, 8), category: "SaaS", details: "Demo", price: 10, minimum: 1 });
    const campaign = await owner.api("campaign", { listing, objective: "Leads", audience: "Pune", budget: 100, days: 5 });
    await staff.ads.api("approval_request", { kind: "campaign_activation", target: campaign.id, reason: "Start" }, 409);
    await one("update campaigns set status='approved' where id=$1", campaign.id);
    const { id } = await staff.ads.api("approval_request", { kind: "campaign_activation", target: campaign.id, reason: "Start" });
    const granted = async () => (await direct(staff.ads, "select approval_granted('campaign_activation',$1) ok", campaign.id))[0].ok;
    assert.equal(await granted(), false);
    await staff.security.api("approval_decide", { id, approve: true });
    assert.equal(await granted(), true);
    assert.equal((await one("select status from campaigns where id=$1", campaign.id)).status, "approved");
  });
  await t.test("direct SQL as growth_runtime cannot bypass the rules", async () => {
    const { id } = await staff.security.api("approval_request", { kind: "suspend_business", target: buyer.org, reason: "Test" });
    for (const sql of ["update members set role='admin'", "update members set disabled=false", "update approvals set state='approved'", "insert into approvals(kind,reason,requester) values('sensitive_export','x',1)", "delete from approvals",
      "select run_approval(a) from approvals a", "select apply_refund('pay_x','ended','x')", "select lock_staff(1,false)", "select * from environment_settings", "insert into role_permissions values('ads','staff.manage')", "update invitations set role='admin'", "select shown_email('a@b.c')"])
      await denied(staff.admin, sql);
    await denied(staff.security, "select approval_decide($1,true,'')", id);
    await denied(staff.support, "select approval_decide($1,true,'')", id);
    await denied(staff.support, "select staff_disable($1)", staff.ads.id);
    await denied(staff.support, "select staff_invite('x@example.test','admin','x')");
    await denied(staff.security, "update organizations set status='suspended' where id=$1", staff.security.org);
    await denied(owner, "update organizations set status='pending' where id=$1", owner.org);
    await denied(owner, "select account_detail($1)", buyer.org);
    await denied(owner, "insert into feature_flags(key,description) values('mine','x')");
    assert.equal((await direct(owner, "select 1 from approvals")).length, 0);
    assert.equal((await direct(owner, "select 1 from feature_flags")).length, 0);
    await assert.rejects(one("update approvals set state='approved',decider=requester,decided=now() where id=$1", id), { code: "23514" });
  });
});
