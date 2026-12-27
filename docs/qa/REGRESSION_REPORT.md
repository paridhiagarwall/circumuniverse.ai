# Regression report

Full local run of `bash growth/verify.sh` on `1f581ba` (`rebuild/growth`), 28 December 2026. The final code adds one spacing rule and two browser tests. A second full run on it passed 29 of 30 suites. The remaining one failed on a wrong pattern in a new test. After the correction that suite passed in Chromium, Firefox and WebKit. Each suite had its own PostgreSQL 17 database and server on this computer. Data was synthetic.

**Result:** the build and all 30 suites passed. The Node test runner counted 295 tests, 0 failures and 0 open to-do items. Browser journeys count their own steps and are not part of the 295.

|Area|Suites|Result|
|---|---|---|
|Code|build, lint, unit|Passed|
|Database|policies, readiness, restore drill, authentication upgrade drill|Passed|
|API|flow and the scenarios for account, advertising, catalog, console, CRM, engagement, inbox, procurement, subscriptions, QA and security|Passed|
|Browser|website, accessibility, and the journeys for the main flow, MFA, account, catalog, procurement, workspace and QA (two suites)|Passed in Chromium|
|Runtime|hosted drill, payment provider drill|Passed with local stand-ins|

## Other browsers

`journey`, `workspace-journey`, `qa-journey` and `qa-fixes-journey` ran on the same product code in Firefox build 1555 and WebKit build 2370. All passed. In WebKit one known defect stays open: QA-15, a page that first opened offline does not recover with Reload. It needs a check on real Safari.

## Performance on this computer

|Measurement|Middle value|95th percentile|
|---|---|---|
|Search over HTTP, 1 client, 100 requests|1.5 ms|2.2 ms|
|Search over HTTP, 10 clients, 100 requests|2.7 ms|11.4 ms|
|Search in the database, 1,000 more products|5.2 ms|5.5 ms|
|Search in the database, 10,000 more products|67.4 ms|70.0 ms|

These values come from one computer without a network. They do not predict a hosted service.

## Failures found on the way

- After new accounts were closed until confirmation, registration returned 500: row policies refused the confirmation email. Fixed.
- The security suite showed that a waiting business name still blocked a second registration. That told a stranger about the first one. Fixed in `039.sql`.
- A hold on a renamed product was refused by another trigger. Fixed by the trigger order in `036.sql`.

## Not run

GitHub Actions, Docker, hosted Supabase, Vercel, Razorpay with real test keys, real email, real phones, real Safari, screen readers, sustained load and acceptance by a person. The tests of the old application did not run in this phase.
