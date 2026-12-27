import pg from "pg";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deliverPending } from "./outbox.js";

// Injected dependencies allow offline unit checks. Abort waits for an active batch.
export async function runWorker({
  pool,
  watch = false,
  signal,
  report = console.log,
  reportError = console.error,
  deliver = deliverPending,
  pause = setTimeout,
  heartbeat = async () => {},
}) {
  try {
    do {
      if (signal?.aborted) break;
      try {
        const { delivered, failed } = await deliver(pool);
        await heartbeat();
        report(JSON.stringify({ delivered, failed }));
      } catch {
        reportError("Local outbox delivery failed");
        if (!watch) return false;
      }
      if (!watch || signal?.aborted) break;
      try {
        await pause(500, undefined, { signal });
      } catch (error) {
        if (!signal?.aborted) throw error;
      }
    } while (!signal?.aborted);
    return true;
  } finally {
    await pool.end();
  }
}

async function main() {
  if (
    process.argv.slice(2).some((arg) => arg !== "--watch") ||
    process.env.PGUSER !== "growth_delivery" ||
    process.env.DATABASE_URL ||
    process.env.PGSERVICE
  )
    throw Error("Invalid worker configuration");
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  try {
    const pool = new pg.Pool({
      max: 1,
      connectionTimeoutMillis: 5000,
      statement_timeout: 10000,
    });
    if (
      !(await runWorker({
        pool,
        watch: process.argv.includes("--watch"),
        signal: controller.signal,
        heartbeat: () =>
          writeFile(
            join(process.env.GROWTH_MAILBOX, ".delivery-health"),
            String(Date.now()),
            { mode: 0o600 },
          ),
      }))
    )
      process.exitCode = 1;
  } finally {
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch(() => {
    console.error("Local outbox worker unavailable");
    process.exitCode = 1;
  });
}
