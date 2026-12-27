import { openAccount } from "./fixture-mail.js";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "./db.js";

if (
  process.env.NODE_ENV !== "test" ||
  !process.env.PGHOST.startsWith("/tmp/") ||
  !process.env.GROWTH_MAILBOX?.startsWith(process.env.PGHOST + "/")
)
  throw Error("Private test socket and mailbox required");
const url = process.env.GROWTH_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))
  throw Error("Local test URL required");
function client() {
  let cookie = "";
  return async (path, data, expected = 200, key) => {
    const response = await fetch(url + "/v1/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        cookie,
        "Content-Type": "application/json",
        "X-Workspace": "growth",
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: JSON.stringify(data),
    });
    const body = await response.json();
    assert.equal(
      response.status,
      expected,
      path + " returned " + response.status + " " + (body.error || ""),
    );
    if (response.headers.has("set-cookie"))
      cookie = response.headers.get("set-cookie").split(";")[0];
    return body;
  };
}
async function waitMessage(email, except) {
  for (let i = 0; i < 100; i++) {
    const message = (await mailbox()).find(
      (m) => !m.purpose && m.email === email && m.token !== except,
    );
    if (message) return message;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error("Recovery message not delivered");
}
const password = randomUUID(),
  email = randomUUID() + "@example.test";
const creds = { email, password };
const dir = process.env.GROWTH_MAILBOX;
const mailbox = async () =>
  Promise.all(
    (await readdir(dir))
      .filter((f) => f.endsWith(".json"))
      .map(async (f) => JSON.parse(await readFile(dir + "/" + f, "utf8"))),
  );
test("recovery invalidation, account privacy and expiry", async () => {
  const first = client(),
    second = client(),
    third = client();
  await openAccount(first, {
    ...creds,
    kind: "buyer",
    name: randomUUID(),
    city: "Pune",
    evidence: "Example",
  });
  await second("login", creds);
  await third("recover", { email: "absent@example.test" });
  assert.ok(!(await mailbox()).some((m) => m.email === "absent@example.test"));
  await third("recover", { email });
  const old = await waitMessage(email);
  await third("recover", { email });
  assert.equal(
    (await mailbox()).filter((m) => !m.purpose && m.email === email).length,
    1,
  );
  await pool.query(
    "update password_resets set expires=now()+interval '13 minutes' where member=(select id from members where email=$1)",
    [email],
  );
  await third("recover", { email });
  const next = await waitMessage(email, old.token);
  const replacement = randomUUID();
  await third("reset", { token: old.token, password: replacement }, 400);
  await third("reset", { token: next.token, password: replacement });
  await third("reset", { token: next.token, password: replacement }, 400);
  for (const session of [first, second])
    assert.equal((await session("state")).me, null);
  await third("login", creds, 401);
  await third("login", { email, password: replacement });
  const { me } = await third("state");
  await pool.query(
    "update sessions set expires=now()-interval '1 second' where member=$1",
    [me.id],
  );
  assert.equal((await third("state")).me, null);
  await third("rfq", { title: "Expired", qty: 1 }, 401);
});
test("idempotent order intake and expired request", async () => {
  const buyer = client(),
    supplier = client(),
    password = process.env.DEMO_PASSWORD;
  await buyer("login", { email: "buyer@example.test", password });
  await supplier("login", { email: "owner@example.test", password });
  const key = randomUUID(),
    body = { title: randomUUID(), qty: 2 };
  const [left, right] = await Promise.all([
    buyer("rfq", body, 200, key),
    buyer("rfq", body, 200, key),
  ]);
  assert.deepEqual(left, right);
  await buyer("rfq", { ...body, qty: 3 }, 409, key);
  const bid = { request: left.id, total: 10, terms: "Delivered", days: 3 };
  await supplier("quote", { ...bid, freight: 11 }, 400);
  const quote = await supplier("quote", bid);
  await pool.query(
    "update requests set expires=now()-interval '1 minute' where id=$1",
    [left.id],
  );
  await buyer("accept", quote, 409);
  await supplier("quote", bid, 409);
  assert.equal(
    (await buyer("state")).requests.find((r) => r.id === left.id).status,
    "expired",
  );
});
test("privileged login fails closed without a code", async () => {
  await client()(
    "login",
    { email: "admin@example.test", password: process.env.DEMO_PASSWORD },
    401,
  );
});
test("database-backed cursors keep private feeds bounded and scoped", async () => {
  const reader = client(),
    stranger = client();
  const password = process.env.DEMO_PASSWORD;
  await reader("login", { email: "buyer@example.test", password });
  await stranger("login", { email: "procurement@example.test", password });
  const { me } = await reader("state");
  const marker = randomUUID();
  const inserted = await pool.query(
    "insert into requests(buyer,title,qty) select $1,$2||n::text,1 from generate_series(1,60)n returning id",
    [me.org, marker],
  );
  const expected = new Set(inserted.rows.map((r) => r.id));
  let page = await reader("state"),
    seen = new Set(),
    cursor;
  for (let i = 0; i < 20; i++) {
    assert.ok(page.requests.length <= 25);
    for (const row of page.requests) {
      assert.equal(row.buyer, me.org);
      assert.ok(!seen.has(row.id), "Cursor returned a duplicate");
      seen.add(row.id);
    }
    const meta = page.feeds.requests;
    if (!meta.more) break;
    assert.ok(meta.next);
    cursor = meta.next;
    page = await reader("state?requestsCursor=" + encodeURIComponent(cursor));
  }
  assert.ok([...expected].every((id) => seen.has(id)));
  const other = await stranger(
    "state?requestsCursor=" + encodeURIComponent(cursor),
  );
  assert.ok(other.requests.every((row) => row.buyer === other.me.org));
  assert.ok(!other.requests.some((row) => expected.has(row.id)));
  const invalid = await reader(
    "state?requestsCursor=" +
      Buffer.from("[9007199254740991]").toString("base64url"),
  );
  assert.ok(invalid.requests.length <= 25);
});
test.after(() => pool.end());
