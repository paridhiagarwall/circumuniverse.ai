// Shared HTTP helpers for scenario tests. Works only against a private local stack.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
if (process.env.NODE_ENV !== "test" || !process.env.PGHOST?.startsWith("/tmp/") || !/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.GROWTH_URL ?? ""))
  throw Error("Run through growth/stack.sh");
export const admin = new pg.Pool({ options: "-c search_path=growth" });
export const one = async (sql, ...args) => (await admin.query(sql, args)).rows[0];
export const all = async (sql, ...args) => (await admin.query(sql, args)).rows;
// Creates a verified organization member with a session. Skips email and codes, which other suites cover.
export async function actor(kind, role = kind === "supplier" ? "owner" : "buyer", org) {
  org ??= (await one("insert into organizations(name,city,kind,status,bio) values($1,'Pune',$2,'verified','Synthetic') returning id", kind + " " + randomUUID(), kind)).id;
  const email = randomUUID() + "@example.test";
  const { id } = await one("insert into members(email,hash,org,role) values($1,'disabled',$2,$3) returning id", email, org, role);
  const token = randomBytes(32).toString("hex");
  await one("insert into sessions(digest,member) values($1,$2)", createHash("sha256").update(token).digest("hex"), id);
  const api = async (action, body, status = 200, key) => {
    const res = await fetch(process.env.GROWTH_URL + "/v1/" + action, {
      method: body ? "POST" : "GET",
      headers: { cookie: "cu=" + token, "X-Workspace": "growth", "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    assert.equal(res.status, status, action + ": " + JSON.stringify(result));
    return result;
  };
  return { id, org, email, api, cookie: "cu=" + token };
}
export { randomUUID };
