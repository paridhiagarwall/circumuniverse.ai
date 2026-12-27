# End-to-end test report

Task CU-QA-001. Commits tested: `8e33c3c` (first review), `2a9a1bb` (security fixes), `360ddf4` (QA fixes) and `fd846ff` (new sign-up flow), 27 and 28 December 2026. The tables show `360ddf4`, unless they say something else. Defects: [QA defect register](QA_DEFECT_REGISTER.md).

An AI reviewer (Claude) ran these tests on one Mac with synthetic data. The reviewer did not write the product code. This is not acceptance by a person.
"Pass" means that the listed steps worked. It does not mean that the product is ready for production.

## Independent retest on `fd846ff`

The tables further below show `360ddf4`. Later, `12fb74e` fixed six defects, and new accounts now stay closed until their email is confirmed. An AI reviewer (Claude) that did not write the product code then tested both changes with its own calls. This is not acceptance by a person. The earlier self-review of the orchestrator is not used as evidence.

**Sign-up flow: the main protection works, with 6 open defects** (QA-28 to QA-33, 2 medium and 4 low). Nobody opened or took over an account without the token and the password together.

| Attack | Result |
|---|---|
| Known, waiting and new address: register twice, sign in, confirm, resend, recover | Same status, text, headers (values of date, etag and rate limit headers left out) and cookies |
| Free, taken and waiting business name | Same answer for all three kinds of address |
| Time, one call at a time, middle of 9 | Register: 100 ms known, 102 ms new. Resend: 1.4 ms known, 0.8 ms new |
| Two sign-ins at the same moment | **The time tells whether an account exists (QA-31)** |
| Register, resend, then invite the address as a supplier | **The message limit tells it too (QA-30)** |
| Only the token, only the password, the token of another account | 401 |
| Used, replaced and expired token | 401 |
| Four confirmations at the same moment | One 200, three 401, one session |
| Register a confirmed address again, also with spaces and capitals | Nothing changed |
| Confirm while a stranger registers the address twice | The owner has the account, the stranger does not. One run |
| Register a waiting address again | The owner must register again. **More harm is possible (QA-28, QA-29, QA-32, QA-33)** |
| Recover and reset on a waiting account | It stays closed. The new password and the token then open it |
| Administrator without a code, before and after a reset | 401 |
| Invited colleague | Joins. **Not when a stranger registered the address (QA-28)** |
| Two accounts confirm one name at the same moment | One 200, one 409. In the browser, another name then works |
| `growth_runtime` as SQL | Cannot call the two functions, and cannot see or open a waiting business |
| `growth_auth` as SQL | Sees no business without a named member, and then only that one. It cannot change `unconfirmed` directly. It can still mark that member's review as confirmed, because it is the trusted role |
| Page: wrong token, lost answers, taken name, resend, sign in too early | Pass in C, F and W. After a lost confirmation the retry says `Invalid credentials`, and Sign in works |

**Six fixes:** QA-20, QA-23, QA-25, QA-26 and QA-27 are closed. QA-24 is reopened: the reason is missing when the other account has no Inbox.

Suites on `fd846ff` with the new QA tests:

| Suite | Result |
|---|---|
| Own browser script, sign-up | 5 passed in each of C, F and W |
| Own browser script, six fixes | 11 passed and 2 failed (both QA-24) in each of C, F and W |
| `qa-fixes-journey` | C and F: 26 passed, 1 todo. W: 25 passed, 2 todo |
| `qa-journey`, C only | 9 passed |
| `qa-scenario` | 9 passed, 4 todo |
| unit, security, account, flow | 89, 50, 15 and 1 passed |
| lint, policies, `journey`, `account-journey`, `mfa-journey` (C) | Pass |

Not tested in this round: the other suites and drills, hosted services, real email, times over a real network, and a real wait of hours (the counts and end times were changed in the test database).

## Journeys

C is Chromium, F is Firefox, W is WebKit. API means a test without a browser.

| Journey | Result | Evidence | Browsers | Defects and limits |
|---|---|---|---|---|
| 1 Supplier activation | Pass with defects | `qa-journey`: registration, wrong code, return for correction, verification, storefront, listing, inquiry, qualified lead | C F W | QA-20, QA-25 |
| 2 Procurement | Pass with defects | `procurement-journey`; `qa-journey`: reject, revise, changed price, double click, cancelled order; `qa-scenario`: races | C F W | QA-26 |
| 3 Software vendor | Pass | `qa-journey`: demo request, deal, reply, won | C F W |  |
| 4 Billing | Pass, simulated | `subscriptions-scenario`, provider drill | C | No real payment |
| 5 Failed payment | Pass, simulated | Provider drill: grace from the unpaid period end, repeated failures, recovery | API |  |
| 6 Refund | Pass, simulated | Provider drill: full and partial refund, review, next renewal | API |  |
| 7 Advertising | Pass | `journey` (marketplace); `qa-journey`: outside channel, second person, creative, results, report | C F W | No ad partner is connected |
| 8 Engagement | Pass with defects | `engage-scenario`; `qa-journey`: draft, publish, scheduled run, one notice | C F W | QA-23, QA-27 |
| 9 Onboarding | Pass | `qa-journey`: 2 of 4 steps done, then the finished list | C F W |  |
| 10 Team permissions | Pass | `qa-journey`: invitation, role menu, revoked session, old code refused, second invitation | C F W |  |
| 11 Tenant isolation | Pass with defects | `qa-journey`: links of two strangers; `workspace-journey` | C F W | QA-24 |
| 12 Razorpay product isolation | Pass, simulated | Provider drill and unit tests: objects of another product change nothing | API | Not run against Razorpay |
| 13 Storage isolation | Pass | `inbox-scenario`; `qa-journey`: a stranger and a visitor get 404 | C F W | Database store only |
| 14 Serverless | Pass, local | Hosted drill: two processes, shared limits, one record | API | Not run on Vercel |
| 15 Scheduled jobs | Pass, local | Hosted drill: overlapping runs and history; unit test: a failed job does not stop the next | API | The real scheduler was not run |
| 16 Public conversion | Pass | `qa-journey`: website, price, registration, workspace | C F W |  |

## Browser runs

| Suite | Chromium | Firefox | WebKit |
|---|---|---|---|
| `journey` | Pass | Pass | Pass |
| `workspace-journey` | 14 passed | 14 passed | 14 passed |
| `procurement-journey` | Pass | Pass | Pass |
| `catalog-journey` | Pass | Pass | Pass |
| `account-journey` | Pass | Pass | Pass |
| `qa-journey` | 9 passed | 9 passed | 9 passed |
| `qa-fixes-journey` | 21 passed, 3 todo | 21 passed, 3 todo | 20 passed, 4 todo |

Four suites have no steps to count: they pass or fail as a whole. Seven suites ran at the same time, and each QA suite took 37 to 64 seconds with the start of its server.
`mfa-journey`, `site-journey` and `accessibility` ran with their standard settings and passed.

On `2a9a1bb`, `workspace-journey` failed once in WebKit at step G-35 and then passed four times. The test now waits for the signed-in page. On `360ddf4` it passed four of four runs.

Playwright's own Firefox and WebKit builds are not installed here. The runs used Firefox build 1555 and WebKit build 2370 through `BROWSER_PATH`. These builds belong to another Playwright version.
One difference between browsers is a defect (QA-15).

## Other suites

| Suite | `8e33c3c` | `360ddf4` |
|---|---|---|
| Unit checks | 88 passed | 89 passed |
| account, catalog, console | 15, 14, 18 passed | 15, 14, 18 passed |
| crm, engage, inbox | 9, 18, 14 passed | 10, 18, 14 passed |
| advertising, procurement, subscriptions | 6, 18, 11 passed | 6, 18, 11 passed |
| flow | 1 passed | 1 passed |
| qa | 4 passed, 3 todo | 7 passed, 1 todo |
| security | 1 failed in setup (QA-14) | 49 passed |
| Hosted drill (ports 4881 and 4882, temporary copy) | 6 passed | 6 passed |
| Provider drill, offline, with two Chromium journeys | 10 + 1 + 1 passed | 10 + 1 + 1 passed |

## Retest of the fixes

QA accepts the three changed expectations: the registration text, status 400 with the day in India for QA-11, and `newestNotice` for QA-12. Marking everything on the server would also read notices that nobody saw yet.

The author of the security fixes also wrote their tests. QA ran them, and tried each finding with its own calls:

| Finding | Own attempt | Result |
|---|---|---|
| SEC-01 | Five spellings of the sign-in path, 70 tries | One shared limit |
| SEC-02 | On `2a9a1bb`: upgrade after 6 prepaid months, and from annual plans | Always ₹3,999 for each month of the larger plan |
| SEC-03 | Six businesses invite one address, in two spellings | 2 messages, then refused |
| SEC-04 | Approve without a version, and with an old one | Refused |
| SEC-05 | New product and rename, with look-alike titles | New product: held. **Rename: public (QA-25)** |
| SEC-06 | Save a guessed buyer address | Same answer as for a wrong guess |
| SEC-07 | Register a known and a new address | Same answer, see below |
| SEC-08 | Look for a ticket subject as the engagement role, in the start data, the overview and the follow-ups only | Not shown |
| SEC-09 | Failed renewal during a trial | Refused, the end stays the same |
| SEC-10 | Accept the quotation of a suspended supplier | Refused |
| SEC-11 | Ask for the two old kinds of approval | Refused |
| SEC-12 | Insert an active campaign, set a fee, confirm a review and verify a business, as SQL in the application role | Refused |
| SEC-13 | A failing cast in three views | No hidden row |
| SEC-14 | Repeat a request key after a change of role | Refused |
| SEC-15 | Invite a former colleague without a free seat | Refused |
| SEC-16 | Make an advertising account as one administrator | Refused, or waits for approval |

On `360ddf4`, SEC-07 was partly open. The page was fixed later, see the retest above. The answer is the same, but the page shows the difference at once: a new address is signed in, and a known one is not. To close it, sign nobody in before the email is confirmed. That is a product decision.

## Exploration in Chromium on `8e33c3c`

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
bash growth/stack.sh 4810 'node growth/qa-fixes-journey.mjs'
BROWSER=webkit BROWSER_PATH=/path/to/pw_run.sh bash growth/stack.sh 4810 'node growth/qa-journey.mjs'
bash growth/stack.sh 4810 'node growth/qa-fixes-journey.mjs'
bash growth/stack.sh 4810 'node --test backend/growth/qa-scenario.js'
```
