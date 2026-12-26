# Sustained local Growth reads

Run from the repository root with Node 22+ and an already running, isolated Growth instance using synthetic data. Keep other traffic off the instance and allow a quiet minute before each run. The check starts no services and uses no credentials.

```sh
GROWTH_URL=http://127.0.0.1:4317 node growth/load-check.mjs > /tmp/growth-load.json
echo $?
```

The example uses the default origin. Only plain HTTP on 127.0.0.1, localhost (pinned to 127.0.0.1), or [::1] is accepted, with an optional port and trailing slash. Requests go directly to loopback and never follow redirects.

## Workload

The check rotates anonymous GETs through the catalogue (`/v1/state`), search (`?q=carton`) and second page (`?page=1`). It spaces starts 200 ms apart across all routes, about 300 requests per minute against the shared 500 per minute limit. Slow reads can overlap. There are no retries or catch-up bursts.

Warm-up covers 300 requests in about one minute. Measurement covers 1,500 requests in about five minutes, 500 per route. Scheduling delays and outstanding reads can extend the run. Progress goes to stderr and the final JSON goes to stdout.

## Interpreting a run

- Exit 0 requires zero failures in both phases and measured p95 below 500 ms on every route. Warm-up latency is excluded.
- Exit 1 indicates a failed check. Inspect each phase's errors for HTTP status counts including 429, transport errors, two-second timeouts and invalid bodies. Keep throttled runs separate and check for competing traffic before repeating.
- Exit 2 rejects the origin before any request.

Success requires HTTP 200 and JSON with a null user (`me`), a listings array of at most 12 items and a boolean `more`. Empty pages are valid. Nearest-rank p50, p95 and p99 measure successful reads through body parsing in milliseconds. A null percentile means no successes. Phase throughput counts successes per elapsed second including the final wait.

Save the JSON alongside the revision, machine, Node and PostgreSQL versions, dataset size and cache state. Repeat with the same conditions. This covers the public HTTP slice of the [performance plan](PERFORMANCE_TEST_REPORT.md). It does not establish production capacity, private feed performance or search correctness.
