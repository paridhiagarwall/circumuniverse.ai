import { pool } from "./db.js";
import { readState } from "./state.js";
import assert from "node:assert/strict";
const db = await pool.connect();
function report(label, times) {
  times.sort((a, b) => a - b);
  console.log(
    label,
    "n",
    times.length,
    "p50",
    times[Math.ceil(times.length * 0.5) - 1].toFixed(2),
    "p95",
    times[Math.ceil(times.length * 0.95) - 1].toFixed(2),
    "ms",
  );
}
try {
  for (const concurrency of [1, 10]) {
    const times = [];
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        for (let i = 0; i < 100 / concurrency; i++) {
          const start = performance.now();
          const r = await fetch((process.env.GROWTH_URL || "http://127.0.0.1:4317") + "/v1/state?q=carton");
          assert.ok(r.ok);
          assert.ok((await r.json()).listings.length);
          times.push(performance.now() - start);
        }
      }),
    );
    report("Loopback search concurrency " + concurrency, times);
  }
  await db.query("begin");
  for (const count of [1000, 9000]) {
    await db.query(
      `with orgs as (
 insert into organizations(name,city,kind,status,plan,ends)
 select 'Perf-'||x||'-'||$1::text,'Pune','supplier','verified','Scale',now()+interval '1 month' from generate_series(1,$1::int/100) x returning id)
 insert into listings(org,title,category,details,price,minimum)
 select id,'Carton '||n,'Physical','Packaging',100,500 from orgs cross join generate_series(1,100) n`,
      [count],
    );
    // Autovacuum does this on a running database. Inside this transaction it cannot.
    if (!process.argv.includes("--stale")) await db.query("analyze listings, organizations");
    const times = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      const d = await readState(
        async (sql, ...args) => (await db.query(sql, args)).rows,
        null,
        { q: "Carton", page: i },
      );
      assert.equal(d.listings.length, 12);
      times.push(performance.now() - start);
    }
    report("SQL only +" + (count === 1000 ? 1000 : 10000) + " listings", times);
  }
} finally {
  await db.query("rollback");
  db.release();
  await pool.end();
}
