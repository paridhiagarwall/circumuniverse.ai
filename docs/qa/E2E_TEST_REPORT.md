# End-to-end test report

Task CU-QA-001. Commit reviewed: `8e33c3c`, 27 and 28 December 2026. Defects: [QA defect register](QA_DEFECT_REGISTER.md).

An AI reviewer (Claude) ran these tests on one Mac with synthetic data. The reviewer did not write the product code. This is not acceptance by a person.
"Pass" means that the listed steps worked. It does not mean that the product is ready for production.

## Journeys

C is Chromium, F is Firefox, W is WebKit. API means a test without a browser.

| Journey | Result | Evidence | Browsers | Defects and limits |
|---|---|---|---|---|
| 1 Supplier activation | Pass | `qa-journey`: registration, wrong code, return for correction, verification, storefront, listing, inquiry, qualified lead | C F W |  |
| 2 Procurement | Pass with defects | `procurement-journey`; `qa-journey`: reject, revise, changed price, double click, cancelled order; `qa-scenario`: races | C F W | QA-03, QA-06, QA-16 |
| 3 Software vendor | Pass | `qa-journey`: demo request, deal, reply, won | C F W |  |
| 4 Billing | Pass, simulated | `subscriptions-scenario`, provider drill | C | No real payment |
| 5 Failed payment | Pass, simulated | Provider drill: grace from the unpaid period end, repeated failures, recovery | API |  |
| 6 Refund | Pass, simulated | Provider drill: full and partial refund, review, next renewal | API |  |
| 7 Advertising | Pass with defects | `journey` (marketplace); `qa-journey`: outside channel, second person, creative, results, report | C F W | QA-10, QA-11. No ad partner is connected |
| 8 Engagement | Pass with defects | `engage-scenario`; `qa-journey`: draft, publish, scheduled run, one notice | C F W | QA-05, QA-12, QA-13 |
| 9 Onboarding | Pass | `qa-journey`: 2 of 4 steps done, then the finished list | C F W |  |
| 10 Team permissions | Pass with defects | `qa-journey`: invitation, role menu, revoked session, old code refused, second invitation | C F W | QA-18 |
| 11 Tenant isolation | Pass with defects | `qa-journey`: links of two strangers; `workspace-journey` | C F W | QA-01, QA-04, QA-14 |
| 12 Razorpay product isolation | Pass, simulated | Provider drill and unit tests: objects of another product change nothing | API | Not run against Razorpay |
| 13 Storage isolation | Pass | `inbox-scenario`; `qa-journey`: a stranger and a visitor get 404 | C F W | Database store only |
| 14 Serverless | Pass, local | Hosted drill: two processes, shared limits, one record | API | Not run on Vercel |
| 15 Scheduled jobs | Pass, local | Hosted drill: overlapping runs and history; unit test: a failed job does not stop the next | API | The real scheduler was not run |
| 16 Public conversion | Pass with defects | `qa-journey`: website, price, registration, workspace | C F W | QA-02, QA-07 |

## Browser runs

| Suite | Chromium | Firefox | WebKit |
|---|---|---|---|
| `journey` | Pass | Pass | Pass |
| `workspace-journey` (14 steps) | 14 passed | 14 passed | 14 passed |
| `procurement-journey` | Pass | Pass | Pass |
| `catalog-journey` | Pass | Pass | Pass |
| `account-journey` | Pass | Pass | Pass |
| `qa-journey` | 10 passed, 9 todo | 10 passed, 9 todo | 9 passed, 10 todo |

`qa-journey` takes 64 to 72 seconds, with the start of its server. Four suites have no steps to count: they pass or fail as a whole.
`mfa-journey`, `site-journey` and `accessibility` ran with their standard settings and passed.

Playwright's own Firefox and WebKit builds are not installed here. The runs used Firefox build 1555 and WebKit build 2370 through `BROWSER_PATH`. These builds belong to another Playwright version.
One difference between browsers is a defect (QA-15). No test needed another change for a browser.

## Other suites

| Suite | Result |
|---|---|
| Unit checks | 88 passed |
| account, catalog, console | 15, 14 and 18 passed |
| crm, engage, inbox | 9, 18 and 14 passed |
| advertising, procurement, subscriptions | 6, 18 and 11 passed |
| flow | 1 passed |
| qa | 4 passed, 3 todo |
| security | **1 failed in setup** (QA-14) |
| Hosted drill | 6 passed, on ports 4881 and 4882 through a temporary copy |
| Provider drill, offline | 10 + 1 + 1 passed, and two Chromium journeys |

## Exploration in Chromium

- Supplier owner, sales, buyer, eleven staff roles, and pending, rejected and suspended businesses were opened at 320 and 1440 px, with long text and in the dark theme. The automatic accessibility check (axe) found no violation. No page had a script error.
- The Tab key left Storefront, Pipeline, Products, Membership and Inbox without a trap.
- Refused links, a lost network, a slow network, double clicks and plan limits gave one correct result, except for the defects in the register.
- The website makes no claim about customer numbers, real payments or connected ad partners. It says that payments are a test and that Google, Meta and LinkedIn are not connected.

## Not tested

- Any hosted service: Vercel, Supabase, Razorpay, real email or a real scheduler.
- Real Safari, phones, and screen readers. WebKit on a Mac is not Safari on an iPhone.
- The provider and lifecycle journeys in Firefox and WebKit.
- The restore and auth-upgrade drills, `readiness`, `auth-concurrency` and the policy SQL. `verify.sh` was not run as a whole, because its ports go beyond the range for this task.
- Load, and tests with people.

## Repeat

```sh
bash growth/stack.sh 4810 'node growth/qa-journey.mjs'
BROWSER=webkit BROWSER_PATH=/path/to/pw_run.sh bash growth/stack.sh 4810 'node growth/qa-journey.mjs'
bash growth/stack.sh 4810 'node --test backend/growth/qa-scenario.js'
```
