import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { roomInWindow } from "./window-fixture.js";
if (process.env.NODE_ENV !== "test" || !process.env.PGHOST?.startsWith("/tmp/growth-hosted.")) throw Error("Run growth/hosted-drill.sh");
const ports = process.env.GROWTH_INSTANCES.split(",").map(Number), host = "preview.example.test";
const admin = new pg.Pool({ options: "-c search_path=growth" });
test.after(() => admin.end());
// Alternates between instances, as a platform would.
let turn = 0;
function send(path, { method = "GET", body, headers = {}, port = ports[turn++ % 2] } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path, method, headers: { host, "content-type": "application/json", ...headers } }, (res) => {
      let text = "";
      res.on("data", (part) => (text += part)).on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: text ? JSON.parse(text) : null }));
    });
    req.on("error", reject);
    req.end(body && JSON.stringify(body));
  });
}
const post = (path, body, headers) => send(path, { method: "POST", body, headers: { origin: "https://" + host, "x-workspace": "growth", ...headers } });
async function signIn(role) {
  const res = await post("/v1/login", { email: role + "@example.test", password: process.env.DEMO_PASSWORD });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.match(res.headers["set-cookie"][0], /HttpOnly; Secure; SameSite=Strict/);
  return res.headers["set-cookie"][0].split(";")[0];
}
test("two instances behave as one server", async (t) => {
  for (const port of ports)
    for (let n = 0; ; n++)
      try { assert.equal((await send("/health", { port })).status, 200); break; }
      catch (error) { if (n > 60) throw error; await new Promise((r) => setTimeout(r, 100)); }
  await t.test("unknown hosts, foreign origins and unsigned job calls are refused", async () => {
    assert.equal((await send("/health", { headers: { host: "evil.example.test" } })).status, 403);
    assert.equal((await post("/v1/login", {}, { origin: "https://evil.example.test" })).status, 403);
    assert.equal((await post("/jobs/run", {})).status, 404);
    assert.equal((await post("/webhooks/razorpay", {})).status, 503);
  });
  const buyer = await signIn("buyer"), owner = await signIn("owner");
  await t.test("connections reused by two tenants never mix them", async () => {
    const names = { [buyer]: "Cobalt Mills", [owner]: "Forma Works" };
    const seen = await Promise.all(Array.from({ length: 120 }, async (_, n) => {
      const cookie = n % 2 ? buyer : owner;
      const { body } = await send("/v1/state", { headers: { cookie } });
      return body.me?.name === names[cookie] && (cookie === owner || body.mine.length === 0);
    }));
    assert.deepEqual([...new Set(seen)], [true]);
    assert.equal((await send("/v1/state")).body.me, null);
  });
  await t.test("the same request sent to both instances creates one record", async () => {
    const key = randomUUID(), body = { title: "Hosted repeat check", qty: 5 };
    const results = await Promise.all(Array.from({ length: 6 }, () => post("/v1/rfq", body, { cookie: buyer, "idempotency-key": key })));
    assert.ok(results.some((r) => r.status === 200));
    const { rows } = await admin.query("select id from requests where title=$1", [body.title]);
    assert.equal(rows.length, 1);
    for (const r of results.filter((r) => r.status === 200)) assert.equal(r.body.id, rows[0].id);
  });
  await t.test("scheduled jobs can overlap and leave a record", async () => {
    await admin.query("insert into sessions(digest,member,expires) select 'expired',id,now()-interval '1 day' from members limit 1");
    const headers = { authorization: "Bearer " + process.env.GROWTH_CRON_SECRET };
    const runs = await Promise.all([1, 2, 3].map(() => send("/jobs/run", { method: "POST", headers })));
    for (const run of runs) assert.equal(run.body.maintenance.ok, true, JSON.stringify(run.body));
    assert.equal(runs.reduce((sum, run) => sum + (run.body.maintenance.sessions ?? 0), 0), 1);
    const { rows: [count] } = await admin.query("select count(*)::int n from job_runs where name='maintenance' and ok and finished is not null");
    assert.equal(count.n, 3);
  });
  await t.test("the sign-in limit is shared, so more instances do not allow more guesses", async () => {
    const statuses = [];
    await roomInWindow(60, 15);
    for (let n = 0; n < 60 && !statuses.includes(429); n++) statuses.push((await post("/v1/login", { email: `nobody${n % 10}@example.test`, password: "x" })).status);
    assert.ok(statuses.includes(429), "no limit reached");
    for (const port of ports)
      assert.equal((await send("/v1/login", { port, method: "POST", body: {}, headers: { "x-workspace": "growth" } })).status, 429);
  });
});
