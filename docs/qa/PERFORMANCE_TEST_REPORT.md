See [executed results](RESULTS.md) for current outcomes. This checklist records the earlier review.

# Performance plan · no measurements

Proposed local baseline, pending workload agreement. Record hardware, PostgreSQL and browser versions, build, network profile, data counts and warm versus cold state. Use isolated synthetic data only.

1. Measure public search and storefront on a fixed mobile profile. Record at least five cold loads per page and repeated filter interactions. Report lab distributions separately from field data. Targets are LCP ≤2.5 s, CLS ≤0.1 and INP ≤200 ms where measurable.
2. Compare 100, 1,000 and 10,000 listings across many suppliers. At 1, 5 and 10 sessions, pace each session at one read per two seconds for five minutes after one minute warm-up. Compare anonymous search, deep pages, buyer history and admin reporting separately. Core read p95 target is below 500 ms. Report sample counts, p50/p95/p99, throughput, errors, 429s and timeouts. Keep throttled runs separate.
3. Exercise concurrent RFQs, competing quotes, distinct buyer inquiries and campaign reporting as history grows. Reconcile order uniqueness, qualified counts and spend after each run. Use revision races for sandbox plan changes. No automatic renewal worker, import queue or external retry path is apparent.
4. Compare query plans, pool wait, CPU, memory and response bytes. [state.js](../../backend/growth/state.js) returns 12 public listings but reads unpaginated private histories and aggregates campaign leads. Check deep offsets and text filtering separately. Repeat under identical conditions before attributing improvements. Do not extrapolate production capacity.
