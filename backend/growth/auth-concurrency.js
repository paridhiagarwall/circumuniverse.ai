import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { marketplaceRowLock } from "./locks.js";
if (
  process.env.NODE_ENV !== "test" ||
  process.env.PGDATABASE !== "growth" ||
  !process.env.PGHOST?.startsWith("/tmp/")
)
  throw Error("Private test socket required");

test(
  "marketplace and auth audit writes cannot form a member/organization lock cycle",
  { timeout: 10000 },
  async () => {
    const options = {
      options: "-c search_path=growth",
      statement_timeout: 5000,
      connectionTimeoutMillis: 3000,
    };
    const owner = new pg.Client(options),
      app = new pg.Client({
        ...options,
        user: "growth_runtime",
        password: process.env.GROWTH_RUNTIME_PASSWORD || "",
      }),
      auth = new pg.Client({
        ...options,
        user: "growth_auth",
        password: process.env.GROWTH_AUTH_PASSWORD || "",
      });
    const digest = randomUUID();
    let pending;
    await Promise.all([owner.connect(), app.connect(), auth.connect()]);
    try {
      const {
        rows: [member],
      } = await owner.query(
        "select id,org from members where email='owner@example.test'",
      );
      assert.ok(member);
      await owner.query("insert into sessions(digest,member) values($1,$2)", [
        digest,
        member.id,
      ]);
      for (const client of [app, auth]) {
        await client.query("begin");
        await client.query("select set_config('growth.digest',$1,true)", [
          digest,
        ]);
      }
      const {
        rows: [{ pid: appPid }],
      } = await app.query("select pg_backend_pid() pid");
      const {
        rows: [{ pid: authPid }],
      } = await auth.query("select pg_backend_pid() pid");
      await app.query(
        "select o.id from organizations o where o.id=$1 " + marketplaceRowLock,
        [member.org],
      );
      await auth.query("select id from members where id=$1 for update", [
        member.id,
      ]);
      pending = app
        .query(
          "insert into events(actor,org,action) values($1,$2,'lock_regression')",
          [member.id, member.org],
        )
        .then(
          (result) => ({ result }),
          (error) => ({ error }),
        );
      let blocked = false;
      for (let i = 0; i < 100; i++) {
        const {
          rows: [{ waiting }],
        } = await owner.query("select $2=any(pg_blocking_pids($1)) waiting", [
          appPid,
          authPid,
        ]);
        if (waiting) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.ok(
        blocked,
        "Marketplace audit must wait for the deliberate member lock",
      );
      const written = await auth.query(
        "insert into events(actor,org,action) values($1,$2,'lock_regression')",
        [member.id, member.org],
      );
      assert.equal(written.rowCount, 1);
      await auth.query("rollback"); // Release the member lock, leaving no test audit row.
      const completed = await pending;
      assert.ifError(completed.error);
      assert.equal(completed.result.rowCount, 1);
      await app.query("rollback");
    } finally {
      await Promise.allSettled([app.query("rollback"), auth.query("rollback")]);
      if (pending) await pending;
      await owner.query("delete from sessions where digest=$1", [digest]);
      await Promise.allSettled([owner.end(), app.end(), auth.end()]);
    }
  },
);
