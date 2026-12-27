import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { runJobs } from "./jobs.js";
import { actor, admin, all, one, randomUUID } from "./client-fixture.js";
// The test drives the engine itself, so run the stack with GROWTH_JOBS=0.
const worker = new pg.Pool({ user: "growth_worker", options: "-c search_path=growth", max: 4 });
test.after(() => Promise.all([admin.end(), worker.end()]));
const run = async (batch = 1000) => (await worker.query("select run_engagement($1) r", [batch])).rows[0].r;
const setting = (key, value) => one("update engage_settings set value=$2 where key=$1", key, value);
const hour = async () => (await one("select extract(hour from now() at time zone 'Asia/Kolkata')::int h")).h;
const skipWait = (org) => one("update journey_runs set due=now() where org=$1 and state='active'", org);
const guidance = (org) => all("select subject,page from notifications where org=$1 and kind='guidance' order by id", org);
const lastRun = (org, journey) => one("select * from journey_runs where org=$1 and journey=$2 order by id desc limit 1", org, journey);
const message = (id, next, extra = {}) => ({ id, type: "message", title: "Title " + id, body: "Text", page: "Dashboard", next, ...extra });
const end = { id: "end", type: "exit" };
const onEvent = (event, nodes, extra = {}) => ({ trigger: { type: "event", event }, start: nodes[0].id, nodes, ...extra });
const field = (name, op, value) => ({ field: name, op, value });
const store = (who) => who.api("store", { bio: "Bio " + randomUUID(), version: who.version = (who.version ?? -1) + 1 });

test("customer engagement", async (t) => {
  await setting("quiet_from", 0);
  await setting("quiet_to", 0);
  const boss = await actor("platform", "admin"), editor = await actor("platform", "engagement"), success = await actor("platform", "success"), support = await actor("platform", "support"),
    analyst = await actor("platform", "analyst"), auditor = await actor("platform", "auditor"), ads = await actor("platform", "ads");
  const start = await analyst.api("analytics", {});
  const publish = async (graph, name = "Test " + randomUUID().slice(0, 8)) => {
    const saved = await editor.api("journey_save", { name, graph });
    assert.deepEqual(saved.problems, []);
    await boss.api("journey_publish", { id: saved.id, revision: saved.revision });
    return saved.id;
  };
  const retire = (id) => boss.api("journey_archive", { id });

  await t.test("trusted events come from committed records and count once", async () => {
    const seller = await actor("supplier"), buyer = await actor("buyer");
    await store(seller);
    const listing = await seller.api("list", { title: "Box " + randomUUID().slice(0, 6), category: "Physical", details: "Private detail", price: 10, minimum: 1 });
    const lead = await buyer.api("lead", { listing: listing.id, consent: true, note: "Private note" });
    await seller.api("qualify", { id: lead.id });
    const rfq = await buyer.api("rfq", { title: "Private title", qty: 5 });
    const quote = await seller.api("quote", { request: rfq.id, total: 500, terms: "7 days", days: 7 });
    await buyer.api("accept", { id: quote.id, revision: 1 });
    const names = async (org) => (await all("select name from product_events where org=$1 order by id", org)).map((e) => e.name);
    assert.deepEqual(await names(seller.org), ["storefront_published", "listing_published", "inquiry_received", "lead_qualified", "quotation_submitted"]);
    assert.deepEqual(await names(buyer.org), ["inquiry_submitted", "quotation_accepted", "order_created"]);
    const stored = JSON.stringify(await all("select props,dedupe from product_events where org=any($1)", [seller.org, buyer.org]));
    assert.equal(/Private|@/.test(stored), false);
    const sample = await one("select * from product_events where org=$1 limit 1", seller.org);
    await one("select record_event($1,$2,null,null,$3)", sample.name, seller.org, sample.dedupe);
    assert.equal((await names(seller.org)).length, 5);
    // A failed request leaves no event.
    await seller.api("list", { title: "Bad", category: "Nope", details: "x", price: 1, minimum: 1 }, 400);
    assert.equal((await names(seller.org)).length, 5);
  });
  await t.test("plan changes and failures become events without duplicates", async () => {
    const owner = await actor("supplier");
    await owner.api("billing", { plan: "Pro", revision: 0, simulateFailure: true });
    await owner.api("billing", { plan: "Pro", revision: 1 });
    await owner.api("billing", { plan: "Pro", revision: 2, simulateFailure: true });
    await owner.api("billing", { plan: "Pro", revision: 3 });
    await owner.api("billing", { plan: "Scale", revision: 4 });
    await owner.api("billing", { plan: "Free", revision: 5 });
    assert.deepEqual((await all("select name from product_events where org=$1 order by id", owner.org)).map((e) => e.name),
      ["payment_failed", "subscription_started", "payment_failed", "payment_recovered", "subscription_upgraded", "subscription_cancelled"]);
  });
  await t.test("client events are limited to an allow-list and cannot forge trusted names", async () => {
    const buyer = await actor("buyer"), other = await actor("supplier");
    for (const name of ["order_created", "subscription_started", "payment_recovered", "business_verified", "anything"]) await buyer.api("track_use", { name, page: "Dashboard", id: 1 }, 400);
    await buyer.api("track_use", { name: "page_viewed", page: "person@example.test" }, 400);
    await buyer.api("track_use", { name: "supplier_viewed", id: 999999 }, 400);
    await buyer.api("track_use", { name: "supplier_viewed", id: other.org });
    await buyer.api("track_use", { name: "marketplace_searched", page: "secret search", q: "secret search" });
    await one("delete from product_events where org=$1 and name='page_viewed'", buyer.org);
    await Promise.all([1, 2, 3].map(() => buyer.api("track_use", { name: "page_viewed", page: "Dashboard" })));
    await boss.api("track_use", { name: "page_viewed", page: "Discover" });
    const saved = await all("select name,source,props from product_events where org=$1 order by name", buyer.org);
    assert.ok(saved.every((e) => e.source === "client") && !JSON.stringify(saved).includes("secret"));
    // Two calls can straddle a five-minute edge.
    assert.ok(saved.filter((e) => e.name === "page_viewed").length <= 2);
    assert.equal((await all("select 1 from product_events where org=$1", boss.org)).length, 0);
    await assert.rejects(admin.query("insert into product_events(name,org,source,dedupe) values('order_created',$1,'client','x')", [buyer.org]), { code: "23514" });
    for (const table of ["product_events", "journey_versions", "journey_runs", "segments", "follow_ups", "engage_preferences"])
      for (const right of ["INSERT", "UPDATE", "DELETE"])
        assert.equal((await one("select has_table_privilege('growth_runtime','growth.'||$1,$2) d", table, right)).d, false, table + right);
  });

  await t.test("segments: operators, groups, injection attempts and lists", async () => {
    const city = "Nagpur " + randomUUID().slice(0, 6), make = async (kind, days) => {
      const who = await actor(kind);
      await one("update organizations set city=$2,created=now()-$3*interval '1 day' where id=$1", who.org, city, days);
      return who;
    };
    const old = await make("supplier", 40), fresh = await make("supplier", 2), buyer = await make("buyer", 10);
    await store(fresh);
    const here = field("city", "is", city);
    const match = async (rule) => (await editor.api("segment_preview", { kind: "dynamic", rule: { all: [here, rule] } })).sample.map((o) => o.id).sort((a, b) => a - b);
    const s = [old.org, fresh.org, buyer.org];
    for (const [rule, expected] of [
      [field("kind", "is", "supplier"), [s[0], s[1]]], [field("kind", "is_not", "supplier"), [s[2]]], [field("days_since_signup", "more_than", 9), [s[0], s[2]]],
      [field("days_since_signup", "less_than", 10), [s[1]]], [field("days_since_signup", "is", 40), [s[0]]], [field("city", "contains", "nagpur"), s], [field("city", "contains", "%"), []],
      [{ event: "storefront_published", op: "did", days: 3 }, [s[1]]], [{ event: "storefront_published", op: "did_not", days: 3 }, [s[0], s[2]]],
      [{ any: [field("kind", "is", "buyer"), { all: [field("kind", "is", "supplier"), field("days_since_signup", "more_than", 30)] }] }, [s[0], s[2]]],
      [field("trial_days_left", "less_than", 5), []], [field("city", "is", "x' or '1'='1"), []], [field("city", "contains", "'; drop table organizations; --"), []],
    ]) assert.deepEqual(await match(rule), expected, JSON.stringify(rule));
    let deep = here;
    for (let n = 0; n < 6; n++) deep = { all: [deep] };
    for (const rule of [{ field: "hash", op: "is", value: "x" }, { field: "city; select 1", op: "is", value: "x" }, field("city", "=", "x"), field("city", "more_than", "x"), field("health", "is", "1 or 1=1"),
      { all: [] }, { all: [here], any: [here] }, { ...here, sql: "select 1" }, { event: "denied", op: "did", days: 3 }, { event: "order_created", op: "did", days: "3) or (1=1" }, {}, deep, { all: "x" }, { all: [null] }])
      await editor.api("segment_preview", { kind: "dynamic", rule }, 400);
    const saved = await editor.api("segment_save", { name: "Nagpur " + city, kind: "dynamic", rule: here });
    assert.equal(saved.total, 3);
    await editor.api("segment_save", { id: saved.id, version: 9, name: "x", kind: "dynamic", rule: here }, 409);
    await editor.api("segment_save", { id: saved.id, version: 1, name: "List " + city, kind: "static", orgs: [buyer.org, buyer.org, boss.org, 99999999] });
    const { versions } = await auditor.api("segment_history", { id: saved.id });
    assert.deepEqual(versions.map((v) => [v.version, v.total]), [[2, 1], [1, 3]]);
  });

  await t.test("validation refuses broken graphs", async () => {
    const delay = (id, next) => ({ id, type: "delay", hours: 1, next }), choose = (id, yes, no) => ({ id, type: "condition", rule: field("kind", "is", "buyer"), yes, no });
    const cases = [
      [onEvent("order_created", [{ id: "a", type: "webhook", next: "end" }, end]), /unknown type/],
      [onEvent("order_created", [message("a", "ghost"), end]), /does not exist/],
      [onEvent("order_created", [message("a"), end]), /no link/],
      [onEvent("order_created", [message("a", "end"), message("b", "end"), end]), /b cannot be reached/],
      [onEvent("order_created", [choose("a", "b", "end"), message("b", "a"), end]), /loop needs a delay/],
      [onEvent("order_created", Array.from({ length: 51 }, (_, n) => ({ id: "n" + n, type: "exit" }))), /1 to 50 steps/],
      [onEvent("page_viewed", [end]), /trigger event/], [onEvent("order_created", [message("a", "end", { channel: "email" }), end]), /turned off/],
      [onEvent("order_created", [message("a", "end", { page: "https://evil.example" }), end]), /known page/], [onEvent("order_created", [end, end]), /share the id/],
      [onEvent("order_created", [end], { exit: { field: "hash", op: "is", value: "x" } }), /Exit rule/], [{}, /no steps/],
      [{ ...onEvent("order_created", [end]), trigger: { type: "segment", segment: 999999 } }, /segment does not exist/],
      [{ ...onEvent("order_created", [end]), trigger: { type: "daily", hour: 24 } }, /hour/],
    ];
    for (const [graph, pattern] of cases) assert.match((await editor.api("journey_validate", { graph })).problems.join(), pattern);
    // Many branches that join again must stay fast, and a loop with a delay is allowed.
    const ladder = [];
    for (let n = 0; n < 24; n++) ladder.push(choose("c" + n, "d" + n, "c" + (n + 1)), { ...choose("d" + n, "c" + (n + 1), "c" + (n + 1)) });
    assert.deepEqual((await editor.api("journey_validate", { graph: onEvent("order_created", [...ladder, { id: "c24", type: "exit" }]) })).problems, []);
    assert.deepEqual((await editor.api("journey_validate", { graph: onEvent("order_created", [choose("a", "b", "end"), delay("b", "a"), end]) })).problems, []);
    const draft = await editor.api("journey_save", { name: "Broken", graph: cases[1][0] });
    assert.equal(draft.problems.length, 1);
    await boss.api("journey_publish", { id: draft.id, revision: 1 }, 400);
    await editor.api("journey_test", { id: draft.id, org: boss.org }, 404);
    await editor.api("journey_archive", { id: draft.id });
  });

  await t.test("a full run: event, delay, condition, message, follow-up, end", async () => {
    const graph = onEvent("storefront_published", [{ id: "wait", type: "delay", hours: 24, next: "ask" }, { id: "ask", type: "condition", rule: field("listings", "is", 0), yes: "tell", no: "end" },
      message("tell", "note", { page: "Storefront" }), { id: "note", type: "task", title: "Call them", next: "end" }, end]);
    const early = await actor("supplier");
    await store(early);
    const id = await publish(graph), who = await actor("supplier"), listed = await actor("supplier");
    await store(who);
    await store(listed);
    await listed.api("list", { title: "Has one", category: "Physical", details: "x", price: 1, minimum: 1 });
    const before = await all("select count(*)::int n from journey_runs");
    const { path } = await editor.api("journey_test", { id, org: who.org });
    assert.deepEqual(path.map((p) => p.node), ["wait", "ask", "tell", "note", "end"]);
    assert.deepEqual([await all("select count(*)::int n from journey_runs"), await guidance(who.org)], [before, []]);
    await run();
    assert.equal(await lastRun(early.org, id), undefined, "events before publication never enrol");
    assert.deepEqual([(await lastRun(who.org, id)).state, (await lastRun(who.org, id)).waiting], ["active", true]);
    await run();
    assert.equal((await guidance(who.org)).length, 0);
    await skipWait(who.org);
    await skipWait(listed.org);
    await run();
    await run();
    assert.deepEqual(await guidance(who.org), [{ subject: "Title tell: Text", page: "Storefront" }]);
    assert.equal((await guidance(listed.org)).length, 0);
    const { runs } = await auditor.api("journey_runs", { id });
    assert.deepEqual(runs.find((r) => r.org === who.org).path.map((p) => [p.node, p.outcome]), [["wait", "Waited 24 hours"], ["ask", "Yes"], ["tell", "Sent"], ["note", "Added a follow-up"]]);
    assert.ok(runs.every((r) => r.state === "done" && r.name));
    const { notifications } = await who.api("state");
    assert.ok(notifications.some((n) => n.kind === "guidance" && n.subject === "Title tell: Text"));
    const task = (await success.api("follow_ups", {})).follow_ups.find((f) => f.org === who.org);
    await success.api("follow_up_done", { id: task.id });
    await success.api("follow_up_done", { id: task.id }, 409);
    // The same event never enrols twice, even if the engine sees it again.
    await one("update product_events set handled=null where org=$1", who.org);
    await run();
    assert.equal((await all("select 1 from journey_runs where org=$1", who.org)).length, 1);
    await retire(id);
  });

  await t.test("exit rule, daily cap, quiet hours and the guidance preference", async () => {
    const wait = { id: "wait", type: "delay", hours: 5, next: "a" };
    const id = await publish(onEvent("storefront_published", [wait, message("a", "b"), message("b", "c"), message("c", "end"), end], { exit: field("listings", "more_than", 0) }));
    const [exits, capped, quiet, off] = await Promise.all([1, 2, 3, 4].map(() => actor("supplier")));
    for (const who of [exits, capped, quiet, off]) await store(who);
    await run();
    await exits.api("list", { title: "Now listed", category: "Physical", details: "x", price: 1, minimum: 1 });
    await skipWait(exits.org);
    await skipWait(capped.org);
    await run();
    assert.deepEqual([(await lastRun(exits.org, id)).state, (await guidance(exits.org)).length], ["exited", 0]);
    assert.equal((await guidance(capped.org)).length, 2);
    let held = await lastRun(capped.org, id);
    assert.deepEqual([held.node, held.state, held.due > new Date()], ["c", "active", true]);
    await one("update notifications set created=created-interval '1 day' where org=$1", capped.org);
    await skipWait(capped.org);
    await run();
    assert.deepEqual([(await guidance(capped.org)).length, (await lastRun(capped.org, id)).state], [3, "done"]);
    const now = await hour();
    await setting("quiet_from", now);
    await setting("quiet_to", (now + 2) % 24);
    await skipWait(quiet.org);
    await run();
    held = await lastRun(quiet.org, id);
    assert.deepEqual([(await guidance(quiet.org)).length, held.node], [0, "a"]);
    const { h } = await one("select extract(hour from due at time zone 'Asia/Kolkata')::int h from journey_runs where id=$1", held.id);
    assert.equal(h, (now + 2) % 24);
    await setting("quiet_from", 0);
    await setting("quiet_to", 0);
    assert.deepEqual(await off.api("guidance_preference", {}), { on: true });
    await (await actor("supplier", "sales", off.org)).api("guidance_preference", { on: false }, 403);
    assert.deepEqual(await off.api("guidance_preference", { on: false }), { on: false });
    await skipWait(off.org);
    await run();
    assert.deepEqual([(await guidance(off.org)).length, (await lastRun(off.org, id)).state], [0, "done"]);
    await retire(id);
    assert.equal((await lastRun(quiet.org, id)).state, "exited");
  });

  await t.test("two workers at once never duplicate a run or a message", async () => {
    const first = await publish(onEvent("storefront_published", [message("a", "end"), end])), second = await publish(onEvent("storefront_published", [message("b", "c"), message("c", "end"), end]));
    const people = await Promise.all(Array.from({ length: 12 }, () => actor("supplier")));
    for (const who of people) await store(who);
    // Hold both engine transactions open together, so they truly overlap.
    const [one_, two] = await Promise.all([worker.connect(), worker.connect()]);
    try {
      for (let turn = 0; turn < 6; turn++) {
        await Promise.all([one_.query("begin"), two.query("begin")]);
        await one_.query("select run_engagement(5)");
        await two.query("select run_engagement(5)");
        await Promise.all([one_.query("commit"), two.query("commit")]);
        await Promise.all([run(5), run(5)]);
      }
    } finally {
      one_.release();
      two.release();
    }
    for (const who of people) {
      assert.equal((await guidance(who.org)).length, 2, "the cap holds across journeys and workers");
      assert.equal((await all("select 1 from journey_runs where org=$1", who.org)).length, 2);
      const sent = await all("select s.run,s.node,count(*)::int n from journey_steps s join journey_runs r on r.id=s.run where r.org=$1 and s.outcome='Sent' group by s.run,s.node", who.org);
      assert.deepEqual([sent.length, sent.every((s) => s.n === 1)], [2, true]);
    }
    await retire(first);
    await retire(second);
  });

  await t.test("errors retry with backoff, then fail without a partial message", async () => {
    const id = await publish(onEvent("storefront_published", [message("a", "b"), { id: "b", type: "task", title: "Later", next: "end" }, end])), who = await actor("supplier"), fine = await actor("supplier");
    await admin.query(`create function growth.break_follow_up() returns trigger language plpgsql as $$begin if new.org=${who.org} then raise exception 'secret detail'; end if; return new; end$$;
      create trigger break_follow_up before insert on growth.follow_ups for each row execute function growth.break_follow_up()`);
    try {
      await store(who);
      await store(fine);
      let last = 0;
      for (let attempt = 1; attempt <= 5; attempt++) {
        await run();
        const r = await lastRun(who.org, id), wait = r.due - new Date();
        assert.deepEqual([r.attempts, r.state, r.reason], [attempt, attempt === 5 ? "failed" : "active", "Error P0001"]);
        assert.ok(wait > last);
        last = wait;
        await skipWait(who.org);
      }
      assert.equal((await guidance(who.org)).length, 0, "the message rolled back with the failed step");
      assert.equal((await lastRun(fine.org, id)).state, "done", "one failure does not stop others");
      await run();
      assert.equal((await lastRun(who.org, id)).attempts, 5);
      assert.equal((await boss.api("journeys_list", {})).journeys.find((j) => j.id === id).failed, 1);
    } finally {
      await admin.query("drop trigger break_follow_up on growth.follow_ups; drop function growth.break_follow_up()");
    }
    await retire(id);
  });
  await t.test("a repeating journey stops at the step limit", async () => {
    const id = await publish(onEvent("storefront_published", [{ id: "a", type: "condition", rule: field("kind", "is", "buyer"), yes: "end", no: "b" }, { id: "b", type: "delay", hours: 1, next: "a" }, end])), who = await actor("supplier");
    await setting("step_limit", 6);
    await store(who);
    for (let n = 0; n < 6; n++) { await run(); await skipWait(who.org); }
    assert.deepEqual([(await lastRun(who.org, id)).state, (await lastRun(who.org, id)).reason], ["failed", "Step limit reached"]);
    await setting("step_limit", 200);
    await retire(id);
  });

  await t.test("pause holds runs, resume continues them, and versions never change", async () => {
    const graph = onEvent("storefront_published", [message("old", "end"), end]), id = await publish(graph), who = await actor("supplier"), during = await actor("supplier");
    await store(who);
    const wait = { ...graph, start: "wait", nodes: [{ id: "wait", type: "delay", hours: 1, next: "old" }, ...graph.nodes] };
    let saved = await editor.api("journey_save", { id, name: "Two versions", graph: wait, revision: 1 });
    await editor.api("journey_save", { id, name: "Stale", graph, revision: 1 }, 409);
    await boss.api("journey_publish", { id, revision: 1 }, 409);
    await boss.api("journey_publish", { id, revision: saved.revision });
    await run();
    assert.equal((await lastRun(who.org, id)).version, 2);
    // A later edit and version leave the running customer on version 2.
    saved = await editor.api("journey_save", { id, name: "Three", graph: onEvent("storefront_published", [message("new", "end"), end]), revision: saved.revision });
    assert.equal((await boss.api("journeys_list", {})).journeys.find((j) => j.id === id).changed, true);
    await boss.api("journey_publish", { id, revision: saved.revision });
    await editor.api("journey_pause", { id });
    await editor.api("journey_pause", { id }, 409);
    await store(during);
    await skipWait(who.org);
    await run();
    assert.deepEqual([(await guidance(who.org)).length, await lastRun(during.org, id)], [0, undefined]);
    await editor.api("journey_resume", { id }, 403);
    await boss.api("journey_resume", { id });
    await run();
    assert.equal((await guidance(who.org))[0].subject, "Title old: Text");
    assert.equal(await lastRun(during.org, id), undefined);
    await assert.rejects(admin.query("update journey_versions set graph='{}' where journey=$1", [id]), { code: "23514" });
    await assert.rejects(admin.query("delete from journey_versions where journey=$1", [id]), { code: "23514" });
    assert.deepEqual((await auditor.api("journey_versions", { id })).versions.map((v) => v.version), [3, 2, 1]);
    await retire(id);
    await boss.api("journey_resume", { id }, 409);
    await editor.api("journey_save", { id, name: "No", graph, revision: saved.revision }, 409);
    const copy = await editor.api("journey_clone", { id });
    assert.equal((await editor.api("journey_open", { id: copy.id })).journey.status, "draft");
  });

  await t.test("segment entry and daily triggers enrol once per entry", async () => {
    const inside = await actor("buyer"), later = await actor("buyer"), city = "Kochi " + randomUUID().slice(0, 6);
    const move = (who, value) => one("update organizations set city=$2 where id=$1", who.org, value);
    await move(inside, city);
    const segment = await editor.api("segment_save", { name: city, kind: "dynamic", rule: field("city", "is", city) });
    const id = await publish({ trigger: { type: "segment", segment: segment.id }, start: "a", nodes: [message("a", "end"), end] });
    const check = async () => { await one("update journeys set checked=null where id=$1", id); await run(); };
    const count = async (who) => (await guidance(who.org)).length;
    await check();
    assert.equal(await count(inside), 0, "members before publication do not enter");
    await move(later, city);
    await check();
    await check();
    assert.equal(await count(later), 1);
    await move(later, "Elsewhere");
    await check();
    await move(later, city);
    await check();
    assert.equal(await count(later), 2);
    await retire(id);
    const daily = await publish({ trigger: { type: "daily", hour: 0, rule: field("city", "is", city) }, start: "a", nodes: [{ id: "a", type: "task", title: "Look", next: "end" }, end] });
    await run();
    await one("update journeys set checked=null where id=$1", daily);
    await run();
    assert.deepEqual((await all("select org from journey_runs where journey=$1 order by org", daily)).map((r) => r.org), [inside.org, later.org].sort((a, b) => a - b));
    await retire(daily);
  });

  await t.test("templates are drafts and the seed never overwrites an edit", async () => {
    const list = (await boss.api("journeys_list", {})).journeys.filter((j) => j.template);
    assert.equal(list.length, 10);
    for (const j of list) {
      assert.equal(j.status, "draft");
      assert.deepEqual((await boss.api("journey_validate", { id: j.id })).problems, [], j.name);
    }
    const { channels } = await boss.api("journeys_list", {});
    assert.deepEqual(channels.filter((c) => c.enabled).map((c) => c.name), ["in_app"]);
    await assert.rejects(admin.query("update engage_channels set enabled=true where name='email'"), { code: "23514" });
  });

  await t.test("facts, health reasons, onboarding and the customer page", async () => {
    const seller = await actor("supplier"), buyer = await actor("buyer");
    assert.deepEqual((await seller.api("onboarding", {})).steps.map((s) => [s.step, s.done]), [["email", true], ["verification", true], ["storefront", true], ["listing", false]]);
    assert.equal((await seller.api("onboarding", { skip: true })).skipped, true);
    assert.equal((await seller.api("onboarding", { skip: false, done: ["listing"] })).percent, 75);
    await boss.api("onboarding", {}, 403);
    const listing = await seller.api("list", { title: "Late", category: "Physical", details: "x", price: 1, minimum: 1 });
    await buyer.api("lead", { listing: listing.id, consent: true, note: "Hello" });
    await one("update leads set consent_at=now()-interval '3 days' where listing=$1", listing.id);
    await one("update events set created=now()-interval '20 days' where org=$1", seller.org);
    await one("update product_events set at=now()-interval '20 days' where org=$1", seller.org);
    await one("update organizations set created=now()-interval '20 days' where id=$1", seller.org);
    const view = await support.api("customer_detail", { id: seller.org });
    assert.deepEqual([view.facts.unanswered, view.facts.health, view.facts.onboarding, view.facts.lifecycle], [1, 70, 100, "active"]);
    assert.deepEqual(view.facts.reasons, ["No activity for 20 days", "1 inquiries wait longer than 48 hours for a reply"]);
    assert.equal(JSON.stringify(view).includes(seller.email), false);
    assert.match(view.members[0].email, /^.\*\*\*@example\.test$/);
    assert.equal((await one("select count(*)::int n from events where actor=$1 and action='customer_viewed' and target=$2", support.id, seller.org)).n, 1);
    const { customers } = await support.api("customers_list", { q: view.name, lifecycle: "active", health: "healthy" });
    assert.deepEqual(customers.map((c) => c.id), [seller.org]);
    assert.equal((await support.api("customers_list", { q: view.name, health: "risk" })).customers.length, 0);
    await support.api("customer_detail", { id: boss.org }, 404);
  });

  await t.test("analytics reports measured values only", async () => {
    const a = await analyst.api("analytics", { days: 30 });
    assert.ok(a.funnel.registered >= a.funnel.verified && a.funnel.verified >= a.funnel.activated && a.funnel.activated > 0);
    assert.ok(a.active.day > 0 && a.active.month >= a.active.week && a.active.week >= a.active.day);
    const gained = (read) => read(a) - read(start);
    assert.deepEqual([(x) => x.rfq.requests, (x) => x.rfq.quoted, (x) => x.rfq.ordered, (x) => x.orders.value, (x) => x.mrr.value, (x) => x.churned].map(gained), [1, 1, 1, 500, 0, 1]);
    assert.ok(a.cohorts.every((c) => c.kept.every((n) => n <= c.size)));
    await analyst.api("analytics", { days: 8 }, 400);
  });

  await t.test("each role gets only its permissions", async () => {
    const seller = await actor("supplier"), draft = await editor.api("journey_save", { name: "Rights", graph: onEvent("order_created", [end]) }), graph = onEvent("order_created", [end]);
    const id = draft.id, rule = field("kind", "is", "buyer");
    const bodies = { customers_list: {}, customer_detail: { id: seller.org }, follow_ups: {}, follow_up_done: { id: 1 }, segments_list: {}, segment_preview: { kind: "dynamic", rule }, segment_save: { name: "x", kind: "dynamic", rule }, segment_history: { id: 1 },
      journeys_list: {}, journey_open: { id }, journey_save: { name: "x", graph }, journey_validate: { id }, journey_test: { id, org: seller.org }, journey_publish: { id, revision: 1 }, journey_pause: { id }, journey_resume: { id }, journey_archive: { id }, journey_clone: { id }, journey_versions: { id }, journey_runs: { id }, analytics: {} };
    const read = ["segments_list", "segment_preview", "segment_history", "journeys_list", "journey_open", "journey_validate", "journey_versions", "journey_runs"], customers = ["customers_list", "customer_detail", "follow_ups", "follow_up_done"];
    const allowed = [[seller, []], [await actor("buyer"), []], [ads, []], [analyst, ["analytics"]], [support, customers], [success, [...customers, ...read, "analytics"]], [auditor, [...read, "analytics"]],
      [editor, [...customers, ...read, "analytics", "segment_save", "journey_save", "journey_test", "journey_pause", "journey_archive", "journey_clone"]]];
    for (const [who, list] of allowed)
      for (const [name, body] of Object.entries(bodies)) if (!list.includes(name)) await who.api(name, body, 403);
    // The database refuses the same actions without the HTTP layer.
    const db = await new pg.Pool({ user: "growth_runtime", options: "-c search_path=growth", max: 1 }).connect();
    try {
      for (const sql of ["select change_journey(1,'publish',1)", "select customer_view(1)", "select save_segment(null,'x','static',null,'{1}',null)", "select engagement_metrics(30)", "select run_engagement(1)", "select org_facts(1)", "insert into journeys(name,graph) values('x','{}')", "update journeys set status='published'"])
        await assert.rejects(db.query(sql), { code: "42501" }, sql);
      assert.equal((await db.query("select * from journeys")).rows.length, 0);
    } finally {
      db.release(true);
    }
    for (const sql of ["select * from growth.members", "select growth.org_facts(1)", "select * from growth.product_events"]) await assert.rejects(worker.query(sql), { code: "42501" }, sql);
  });

  await t.test("the scheduled job runs the engine, and old events are pruned", async () => {
    const who = await actor("supplier");
    await store(who);
    await one("update product_events set at=now()-interval '181 days' where org=$1", who.org);
    const report = await runJobs({ worker, only: ["engagement"] });
    assert.deepEqual([report.engagement.ok, report.engagement.pruned], [true, 1]);
    assert.equal((await all("select 1 from product_events where org=$1", who.org)).length, 0);
  });
});
