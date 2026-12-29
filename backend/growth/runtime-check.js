import test from "node:test";
import assert from "node:assert/strict";
import { databaseConfig, missingSettings, stage } from "./runtime.js";
import { hostedTransport } from "./hosted.js";
import { authorized, runJobs } from "./jobs.js";
const long = "x".repeat(40);
const preview = { VERCEL: "1", VERCEL_ENV: "preview", GROWTH_STAGE: "preview", NODE_ENV: "production", PGHOST: "pool.example.test", PGDATABASE: "postgres",
  GROWTH_DB_CA: "synthetic", GROWTH_HOST: "app.example.test", GROWTH_DB_TENANT: "ref", GROWTH_RUNTIME_PASSWORD: long, GROWTH_AUTH_PASSWORD: long,
  GROWTH_DELIVERY_PASSWORD: long, GROWTH_WORKER_PASSWORD: long, GROWTH_CRON_SECRET: long, GROWTH_MFA_SECRET: "a".repeat(64) };
test("commercial production and incomplete previews never start", () => {
  assert.equal(stage({ NODE_ENV: "test" }), "local");
  assert.equal(stage(preview), "preview");
  for (const env of [{}, { NODE_ENV: "production" }, { ...preview, VERCEL_ENV: "production" }, { ...preview, GROWTH_STAGE: undefined }, { VERCEL: "1", NODE_ENV: "development" }])
    assert.throws(() => stage(env));
  assert.deepEqual(missingSettings(preview), []);
  for (const [change, name] of [[{ GROWTH_CRON_SECRET: "short" }, "GROWTH_CRON_SECRET"], [{ GROWTH_PAYMENT_MODE: "razorpay_test" }, "GROWTH_PAYMENT_MODE"],
    [{ DATABASE_URL: "postgres://owner" }, "DATABASE_URL"], [{ VITE_DB_PASSWORD: "x" }, "VITE_ secret"]])
    assert.deepEqual(missingSettings({ ...preview, ...change }), [name]);
});
test("a hosted connection is small, encrypted, role-scoped and sends no startup options", () => {
  const config = databaseConfig("growth_auth", { env: preview, password: long });
  assert.equal(config.user, "growth_auth.ref");
  assert.equal(config.port, 6543);
  assert.equal(config.ssl.rejectUnauthorized, true);
  assert.ok(config.max <= 2);
  assert.equal("options" in config, false);
});
test("a hosted request must name a known host and its own origin", () => {
  const app = Object.assign((req, res) => res.end("app"), { set() {} });
  const { handler, cookie } = hostedTransport(app, preview);
  assert.equal(cookie.secure, true);
  const send = (headers, method = "POST", url = "/v1/login") => {
    let body;
    const single = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, [v]]));
    handler({ headers, headersDistinct: single, method, url }, { writeHead() {}, end: (value) => (body = value) });
    return body === "app";
  };
  const host = "app.example.test";
  assert.equal(send({ host, origin: "https://" + host }), true);
  assert.equal(send({ host, "x-workspace": "growth" }), true);
  assert.equal(send({ host }, "POST", "/jobs/run"), true);
  assert.equal(send({ host }, "GET"), true);
  assert.equal(send({ host }), false);
  assert.equal(send({ host, origin: "http://" + host }), false);
  assert.equal(send({ host, origin: "https://other.example.test" }), false);
  assert.equal(send({ host: "other.example.test" }, "GET"), false);
  assert.equal(send({ host, "sec-fetch-site": "cross-site", "x-workspace": "growth" }), false);
});
test("the job route needs an exact bearer secret", () => {
  assert.equal(authorized("Bearer " + long, long), true);
  for (const header of [undefined, "", long, "Bearer " + long + "x"]) assert.equal(authorized(header, long), false);
  assert.equal(authorized("Bearer ", ""), false);
  assert.equal(authorized("Bearer undefined", undefined), false);
});
test("one failed job is recorded without its message and does not stop the next", async () => {
  const calls = [];
  const worker = { async query(sql, args) { calls.push([sql, args]); return { rows: [{ id: 1, result: { sessions: 2 } }] }; } };
  const report = await runJobs({ worker, delivery: {}, only: ["mail", "maintenance"], deliver: async () => { throw Error("private@example.test"); } });
  assert.deepEqual(report, { mail: { ok: false, error: "failed" }, maintenance: { ok: true, sessions: 2 } });
  assert.equal(JSON.stringify(calls).includes("private@"), false);
});
