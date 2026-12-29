// Bounded scheduled work. Any scheduler can call it, and overlapping or repeated calls are safe.
import { createHash, timingSafeEqual } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { databaseConfig, missingSettings } from "./runtime.js";
import { deliverPending } from "./outbox.js";

const digest = (value) => createHash("sha256").update(value).digest();
export const authorized = (header, secret) =>
  typeof secret === "string" && secret.length >= 32 && typeof header === "string" && timingSafeEqual(digest(header), digest("Bearer " + secret));

const jobs = {
  maintenance: ({ worker }) => worker.query("select run_maintenance() result").then((r) => r.rows[0].result),
  engagement: ({ worker }) => worker.query("select run_engagement(100) result").then((r) => r.rows[0].result),
  campaigns: ({ worker }) => worker.query("select end_campaigns() ended").then((r) => r.rows[0]),
  mail: ({ delivery, deliver }) => deliver(delivery),
};
// Each job reports alone, so one failure never hides or stops the others.
export async function runJobs({ worker, delivery, deliver = deliverPending, only = Object.keys(jobs) }) {
  const report = {};
  for (const name of only) {
    const { rows: [{ id }] } = await worker.query("select start_job($1) id", [name]);
    let ok = true, detail;
    try {
      detail = await jobs[name]({ worker, delivery, deliver });
    } catch (error) {
      ok = false;
      detail = { error: /^[A-Za-z0-9_]{1,40}$/.test(error?.code ?? "") ? error.code : "failed" };
    }
    await worker.query("select finish_job($1,$2,$3)", [id, ok, detail]);
    report[name] = { ok, ...detail };
  }
  return report;
}
let pools;
export function jobPools(env = process.env) {
  return (pools ??= {
    worker: new pg.Pool(databaseConfig("growth_worker", { env, max: 1, password: env.GROWTH_WORKER_PASSWORD })),
    delivery: new pg.Pool(databaseConfig("growth_delivery", { env, max: 1, password: env.GROWTH_DELIVERY_PASSWORD })),
  });
}
// Local loop. A hosted preview calls POST /jobs/run instead.
async function main() {
  if (missingSettings().length) throw Error("Missing settings");
  const watch = process.argv.includes("--watch"), stop = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop.abort());
  const { worker, delivery } = jobPools();
  do {
    // The local mail worker already runs separately, so this loop leaves mail to it.
    console.log(JSON.stringify(await runJobs({ worker, delivery, only: Object.keys(jobs).filter((name) => name !== "mail") })));
    if (watch) await new Promise((done) => { const t = setTimeout(done, 5000); stop.signal.addEventListener("abort", () => { clearTimeout(t); done(); }, { once: true }); });
  } while (watch && !stop.signal.aborted);
  await Promise.all([worker.end(), delivery.end()]);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(() => { console.error("Scheduled jobs unavailable"); process.exitCode = 1; });
