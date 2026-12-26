import { Agent, get } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

const raw = process.env.GROWTH_URL ?? "http://127.0.0.1:4317";
const match = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::([0-9]{1,5}))?\/?$/.exec(raw);
const port = Number(match?.[2] ?? 80);
if (!match || port < 1 || port > 65535) {
  console.error("GROWTH_URL must be a loopback HTTP origin, e.g. http://127.0.0.1:4317");
  process.exit(2);
}

// Pin localhost to IPv4. A dedicated direct agent avoids environment proxies.
// node:http never follows redirects or stores cookies.
const hostname = match[1] === "[::1]" ? "::1" : "127.0.0.1";
const agent = new Agent({ keepAlive: true });
const paths = ["/v1/state", "/v1/state?q=carton", "/v1/state?page=1"];
const intervalMs = 200;
const timeoutMs = 2000;
const targetMs = 500;

function read(path) {
  const start = performance.now();
  const signal = AbortSignal.timeout(timeoutMs);
  return new Promise((resolve) => {
    function finish(error) {
      resolve({ path, ms: performance.now() - start, error });
    }
    function failed() {
      finish(signal.aborted ? "timeout" : "transport");
    }
    get({ hostname, port, path, agent, signal }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("error", failed);
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => {
        if (response.statusCode !== 200) return finish("HTTP " + response.statusCode);
        try {
          const state = JSON.parse(body);
          if (state.me === null && Array.isArray(state.listings) &&
              state.listings.length <= 12 && typeof state.more === "boolean") {
            return finish(null);
          }
        } catch {
          // Count malformed JSON without printing response contents.
        }
        finish("invalidBody");
      });
    }).on("error", failed);
  });
}

function summarize(samples) {
  const errors = {};
  const times = [];
  for (const { error, ms } of samples) {
    if (error) errors[error] = (errors[error] ?? 0) + 1;
    else times.push(ms);
  }
  times.sort((a, b) => a - b);
  const percentile = (p) => times[Math.ceil(times.length * p / 100) - 1] ?? null;
  return {
    attempts: samples.length,
    successes: times.length,
    failures: samples.length - times.length,
    errors,
    p50Ms: percentile(50),
    p95Ms: percentile(95),
    p99Ms: percentile(99),
  };
}

async function runPhase(seconds) {
  const start = performance.now();
  const pending = [];
  // Space starts across all routes. Never catch up with a burst after a delay.
  for (let i = 0; i < seconds * 1000 / intervalMs; i++) {
    pending.push(read(paths[i % paths.length]));
    await sleep(intervalMs);
  }
  const samples = await Promise.all(pending);
  const elapsedSeconds = (performance.now() - start) / 1000;
  const total = summarize(samples);
  return {
    elapsedSeconds,
    successfulReadsPerSecond: total.successes / elapsedSeconds,
    ...total,
    routes: Object.fromEntries(paths.map((path) => [
      path, summarize(samples.filter((sample) => sample.path === path)),
    ])),
  };
}

try {
  console.error("Warming up for 1 minute...");
  const warmup = await runPhase(60);
  console.error("Measuring for 5 minutes...");
  const measured = await runPhase(300);
  const pass = warmup.failures === 0 && measured.failures === 0 &&
    Object.values(measured.routes).every(({ p95Ms }) => p95Ms !== null && p95Ms < targetMs);
  console.log(JSON.stringify({ pass, hostname, port, intervalMs, timeoutMs, targetMs, warmup, measured }, null, 2));
  if (!pass) process.exitCode = 1;
} finally {
  agent.destroy();
}
