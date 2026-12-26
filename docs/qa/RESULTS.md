# Growth verification record

Local development only. See [release gates](../../BLOCKERS.md). The other QA files are planning and static review snapshots. This record supersedes them for executed checks.

## Regression

- Original npm run build passed with a large chunk warning. Original npm run lint reported React and unused variable warnings. No type-check script. Node 26.7.0 and disposable PostgreSQL 17.
- Original backend npm test ran 917 tests. Two failed in auth.p0.test.js concerning the universal code and attempt handling. After removing the unconditional comparison, 43 authentication cases passed. A subsequent full run passed 917 assertions but Vitest also collected the new Node suite as empty. Renamed that suite to flow.js and invoked it separately. Legacy retest passed all 917 in 79 files.
- Compatible npm audit fixes evaluated in a temporary clean checkout with npm ci --ignore-scripts. Both Vite builds passed. Missing simulated gateway settings initially caused 21 legacy failures. With a generated JWT secret and dummy RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, all 917 passed again in 79 files. No real provider credentials required. Run legacy tests only against brand new disposable storage because globalSetup forces sync.
- Production dependency advisory counts with npm audit --omit=dev changed from 2 high in root and 4 high plus 8 moderate in backend to zero root and 6 moderate backend, zero high or critical. Including development packages backend had 10 moderate. No forced major downgrade. The installed workspace dependencies may differ until a fresh install. Advisory counts do not establish application security.
- Growth lint reported five warnings in the frontend entry and Express error middleware. No dedicated type-check, fresh secret scan, full coverage, real provider tests, live deployment or WCAG certification.

## Growth scenarios

The API scenario initially failed before the server existed. node --test backend/growth/flow.js then passed one integrated scenario. The expanded version checks anonymous denials across commands, pending buyer and supplier restrictions, duplicate registrations, self-verification denial, invalid price/currency/quantity/budget, repeated billing revisions, failed payment, Free and Pro caps, Scale publication, downgrade visibility, foreign campaign approval, cancellation, invalid attribution, duplicate inquiry, foreign lead qualification and exact denied actor/org/target, private quote visibility, unrelated buyer rejection, competing acceptance of one quote with HTTP 200 and 409 and exactly one order, targeted moderation and logout.

node growth/journey.mjs passed a Chromium multi-context run. Initial mistakes were selecting the form instead of the campaign card and later scoping the audit assertion ID incorrectly. Fixed both and reran. J1 supplier registration, manual verification, publication and qualification. J2 buyer registration, two quotes sorted by total and one PO. J3 SaaS demo inquiry into CRM. J4 plan changes and cancellation with limits exercised in API. J5 managed campaign through manual spend and one qualified lead. J6 verification, moderation and audit. J7 browser session attempted foreign lead mutation, received 403 and admin saw a matching denial. Additional sales, procurement, owner and buyer sign-ins and role navigation checked. Traces for seeded sessions are local temporary artifacts only. Screenshots show synthetic records from test runs.

[Desktop](screens/1360.png) · [Tablet](screens/820.png) · [Phone](screens/390.png) · [Comparison](screens/comparison.png) · [Campaign](screens/campaign.png). Document widths matched 1360, 820 and 390 respectively. No device lab, mobile checkout, Firefox or WebKit run.

## Search timing

Run node backend/growth/benchmark.js against seeded disposable storage. Local results only. Search query carton, 100 requests per concurrency level with response parsing. Database-only readState measured 20 pages with synthetic data inside a rolled-back transaction. Nearest rank p95 in milliseconds.

|Workload|Before|Window rank|Updated dependencies clean sandbox|
|---|---:|---:|---:|
|HTTP concurrency 1|0.85|0.96|1.78|
|HTTP concurrency 10|6.56|5.81|6.89|
|SQL +1,000 listings|9.20|8.11|2.40|
|SQL +10,000 listings|80.11|19.45|18.43|

The catalog view now ranks once per supplier instead of counting earlier listings per row. The short runs use different warm cache and fixture states. No causal inference for minor differences, sustained load promise, Core Web Vitals or production SLA. Private state payload growth, bulk import, payment and campaign volume still require tests.
