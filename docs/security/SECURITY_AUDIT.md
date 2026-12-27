# Security audit: CircumUniverse Growth

Task CU-SEC-001. Commit reviewed: `87a1c25` (`rebuild/growth`), 27 December 2026.

**Who did this.** The reviewer is an AI agent (Claude). It worked separately from the agents that wrote the code and changed no product code. No person reviewed the system, and no professional penetration test took place. This audit does not replace one.

## Result

No way was found to read or change another tenant's private records through the API, and no staff role gained a command outside its permissions. There are 16 open findings: 5 medium and 11 low. None is critical or high while payments are simulated. Fix SEC-01, SEC-02 and SEC-03 before real customers or real money.

| ID | Severity | Finding |
|---|---|---|
| SEC-01 | Medium | An encoded path skips the sign-in limit |
| SEC-02 | Medium (high with real payments) | Prepaid months are upgraded at the price of one month |
| SEC-03 | Medium | The product can flood a stranger's mailbox |
| SEC-05 | Medium | A hidden product can be published again |
| SEC-11 | Medium | Two kinds of approval have no effect |
| SEC-04 | Low | A campaign can be approved without naming its version |
| SEC-06 | Low | The CRM confirms a guessed buyer address |
| SEC-07 | Low | Registration tells which addresses exist |
| SEC-08 | Low | The engagement role sees ticket subjects |
| SEC-09 | Low | A failed renewal adds grace days to a trial |
| SEC-10 | Low | A suspended supplier's quotation can be accepted |
| SEC-12 | Low (second layer) | The database accepts rows that skip steps |
| SEC-13 | Low (second layer) | Failing casts in views show hidden text |
| SEC-14 | Low | A stored answer is replayed after a permission ends |
| SEC-15 | Low | A returning colleague does not need a free seat |
| SEC-16 | Low | One administrator can create the second advertising account |

"Second layer" means that the attacker must already run SQL as the application role. The API did not allow that.

## Scope and method

Read: migrations 001 to 035, the modules in `backend/growth`, the workspace code that handles exports and links, and the build and hosting settings. Tested: private local stacks with synthetic data, over HTTP and as SQL in the application role. The older `backend/` service was not reviewed, except for the dependency and secret checks.

The tests are in [security-scenario.js](../../backend/growth/security-scenario.js). Each finding has a test with its number, marked `todo`. It states the wanted behaviour and fails today. Remove the mark with the fix. To reproduce the findings:

```sh
npx vite build growth
bash growth/stack.sh 4460 'node --test backend/growth/security-scenario.js'
```

The scenario uses the next ports too. Leave ten free.

## Findings

Paths are relative to `backend/growth`.

### SEC-01 Encoded path skips the sign-in limit (medium)

- **Where:** `app.js:129-143` lists literal paths for the limit of 40 a minute. `app.js:158` matches `/v1/:action` after decoding.
- **Reproduce:** Send 60 wrong passwords to `/v1/%6Cogin`. All 60 get 401. On `/v1/login`, try 41 gets 429. The hosted entry with its shared limit behaves the same.
- **Impact:** Password and code guessing rises from 40 to 500 tries a minute for each address. There is no limit for each account. Every command in that list is affected.
- **Fix:** Choose the limit from the decoded `req.params.action` inside the route. Add a limit for each account.

### SEC-02 Prepaid months upgraded at the price of one (medium, high with real payments)

- **Where:** `029.sql:110-111` caps the remaining share at 1, but `029.sql:118` keeps the full end date. `029.sql:133-145` accepts a renewal at any time.
- **Reproduce:** Start Pro monthly, renew 11 times, then upgrade to Scale. The business pays 20,488 for 12 months of Scale. The price is 47,988.
- **Impact:** Lost revenue. Payments are simulated today. The provider path was not shown to have this problem.
- **Fix:** Refuse a renewal before the last days of the period, or price every prepaid period in the upgrade.

### SEC-03 Mailbox flooding (medium)

- **Where:** `team.js:60-70` (`resend`) and `team.js:78-111` (`invite`, `revoke`). Only `recover` waits between messages.
- **Reproduce:** Register with a victim's address and call `resend` 12 times: 13 messages. Or invite and revoke one address 12 times: 12 messages.
- **Impact:** Unwanted mail to people who never used the product, and damage to the sender's reputation. `invite` has only the general limit.
- **Fix:** Limit messages for each recipient and for each organization, across all kinds.

### SEC-05 Hidden product published again (medium)

- **Where:** `app.js:418` (`list`), `app.js:534` (`remove_listing`). The hold in `026.sql` covers only a restore of the same row.
- **Reproduce:** Staff hide a listing. `catalog_restore` gets 409. The supplier calls `remove_listing`, then `list` with the same title. The product is public again.
- **Impact:** A moderation decision lasts only as long as the supplier respects it.
- **Fix:** Keep the hold after removal, and send new products of a supplier with a held product to review.

### SEC-11 Two kinds of approval have no effect (medium)

- **Where:** `027.sql:304` leaves the effect to the owning module, and `027.sql:327` offers `approval_granted`. No product code calls it. See `advertising.js:36-64`.
- **Reproduce:** The ads role starts a campaign that has no `campaign_activation` approval. In the other direction, an approved `publish_journey` still gets 403 on `journey_publish`. `sensitive_export` has no effect either, by source review.
- **Impact:** Staff can believe that a second person controls campaign starts. No such control exists. The customer's own approval is still required.
- **Fix:** Check `approval_granted` in the owning commands, or remove these kinds and correct the permission matrix.

### SEC-04 Campaign approved without its version (low)

- **Where:** `advertising.js:17` accepts a missing `version` for marketplace campaigns.
- **Reproduce:** The offer changes from a fee of 10 to 999,999. The customer sends `advance` to `approved` without a version. It succeeds.
- **Impact:** Another client can approve terms that the person did not see. The workspace sends the version.
- **Fix:** Require the version for every channel.

### SEC-06 CRM confirms a guessed buyer address (low)

- **Where:** `024.sql:79-82`, `crm_partner` matches member addresses.
- **Reproduce:** A supplier saves a contact with a guessed address, then quotes on that buyer's request. A correct guess links the contact to the buyer. A wrong guess does not.
- **Impact:** A supplier can confirm who works for a buyer without consent.
- **Fix:** Match an address only after the buyer shared it.

### SEC-07 Registration tells which addresses exist (low)

- **Where:** `app.js:305-315` and the duplicate answer at `app.js:780`.
- **Reproduce:** Register a known address: 409. A new one: 200. `recover` gives the same answer for both, with a time difference near 1 ms.
- **Fix:** Give one answer and send the difference by email.

### SEC-08 Engagement role sees ticket subjects (low)

- **Where:** `028.sql:568-577`, `customer_view`.
- **Reproduce:** The engagement role gets 403 on `support_queue`, but `customer_detail` returns the ticket subjects.
- **Fix:** Return tickets only with `support.read`.

### SEC-09 Failed renewal adds grace days to a trial (low)

- **Where:** `billing.js:150` and `029.sql:211-213`.
- **Reproduce:** During a trial, call `billing` with `plan: "Pro"` and `simulateFailure: true`. The grace period is set to three days after the trial.
- **Fix:** Refuse this step during a trial, as `subscription_apply` does.

### SEC-10 Quotation of a suspended supplier accepted (low)

- **Where:** `app.js:645-670` does not read the supplier's status.
- **Reproduce:** Suspend a supplier with an open quotation. The buyer accepts it and an order is created.
- **Fix:** Require a verified supplier in the first query.

### SEC-12 Database accepts rows that skip steps (low, second layer)

- **Where:** Grants at `002.sql:47-55`. `guard_campaign` runs only on update (`032.sql:54`), and the fee is fixed only after approval (`032.sql:50`).
- **Reproduce:** In a customer session as `growth_runtime`: insert a campaign with status `active`, approve a campaign with `fee=0` in one update, or set `reviews.confirmed` on the own review.
- **Fix:** Grant inserts by column, run the guard on insert, compare the terms during approval, and move the confirmation into a function.

### SEC-13 Failing casts in views show hidden text (low, second layer)

- **Where:** `listing_labels` (`005.sql:3`), `catalog` (`032.sql:116`), `directory` (`002.sql:37`). No view sets `security_barrier`.
- **Reproduce:** `select 1 from listing_labels where title::int=1`. The error quotes a title. On `catalog` it quoted the title of another tenant's archived product.
- **Fix:** Set `security_barrier` on these views and measure the search speed again.

### SEC-14 Stored answer replayed after a permission ends (low)

- **Where:** `app.js:732-740` returns the stored answer before the command checks permission.
- **Reproduce:** Support reads `customer_detail` with a request key. The role changes to analyst. A new call gets 403. The old key returns the full record, without a new audit event.
- **Impact:** Only the same person can do this, with data already seen. The role was changed directly in the database for the test. A normal role change also ends the session, so the person must sign in again.
- **Fix:** Do not store answers of read commands, and check permission before a replay.

### SEC-15 Returning colleague does not need a free seat (low)

- **Where:** `027.sql:119` enables the old account. The seat check runs only when a member is added.
- **Reproduce:** Remove a colleague, invite the same address again, and let the plan fall to Free. The colleague joins as the third person on two seats. A new address gets 409.
- **Fix:** Check seats when `disabled` becomes false.

### SEC-16 One administrator can create the second advertising account (low)

- **Where:** `027.sql:133-139` does not count `ads` as a sensitive role.
- **Reproduce:** An administrator invites a second `ads` account that the same person controls. No approval is needed.
- **Impact:** One person can pass the two-person advertising review. The audit log records the invitation.
- **Fix:** Require approval for each role that takes part in a two-person check.

### Notes without a test

- Malformed values reach the database and give a general 500: a text id in `crm_save_contact`, and a null character in `track` and `track_use`. No detail leaks.
- The content policy allows styles and fonts from any `https:` address. Scripts are limited to the own origin.
- The product export (`growth/workspace/catalog/csv.js:27`) does not mark a formula after leading spaces. The contact export does.
- The hosted entry trusts one proxy. If someone can reach it without that proxy, a forged `X-Forwarded-For` value resets every limit. Confirm that the host always overwrites the header.

## What held

- **Tenants:** strangers, rivals and signed-out callers saw no private row in any table that the application role can read, and changed none. 38 commands with another tenant's ids changed nothing in 26 tables. No staff role read trade or CRM records.
- **Database roles:** functions with owner rights refused strangers. Each of the five roles reached only its own tables.
- **Accounts:** session rotation, fixation, expiry, sign-out, disabled members, reset links that work once and end sessions, required authenticator, code replay, invitation address, role and reuse.
- **Approvals:** self approval, replay, a requester who left, two people deciding at once, and two administrators removing each other at once.
- **Business rules:** double acceptance, changed and expired quotations, one trial, exact price, listing and seat races, negative and huge numbers, fixed campaign terms and the budget limit.
- **Requests:** keys bound to one person, command and body. Forged, changed and foreign webhooks refused.
- **Input:** SQL text, segment rules, prototype keys, body size, false images, path traversal, formulas at the start of a cell, and line breaks in addresses.
- **Browser:** other origins, hosts and content types refused. No cross-origin access. Security headers present.
- **Limits:** other spellings of the path and forged addresses did not reset the sign-in limit in local mode.
- **Bundle and dependencies:** no source maps, settings or demo accounts in the bundle. `npm audit --omit=dev` found 0 problems in both package folders.
- **Secrets:** ten patterns over the branch history gave one match, a test-key shape in the old `backend/tests/paymentsTenant.p0.test.js`. It looks like a fixture. The owner should confirm it.

## Test results

| Check | Result |
|---|---|
| Security scenario | 35 tests: 19 pass, 0 fail, 16 todo |
| Unit tests, lint | Pass. Lint has older warnings |
| Administration, subscriptions, advertising | 18, 11 and 6 pass |
| CRM, catalog, engagement | 9, 14 and 18 pass |
| Main flow, sign-in concurrency | 1 and 1 pass |
| Hosted entry, two local instances | 6 pass, plus manual checks of forwarded addresses, origins and the encoded path |
| Payment provider, offline | 12 pass. The browser part was switched off |

Two runs failed because of ports, not the product. The first administration run (17 failures) met a process left by this review. One security run met another agent's local stack on port 4480 and sent it requests that were refused with 401. Both suites passed on free ports.

## Not tested

- Any deployed service, its real proxy, network, TLS, database settings or backups.
- The real payment provider, real email delivery and real advertising accounts.
- Browser attacks in a real browser. Stored markup was checked by reading the code for unsafe rendering, not by running it.
- Load, denial of service and slow regular expressions, beyond one deeply nested rule.
- Precise timing attacks. Only small samples were taken.
- The logs of a hosted service, and the older `backend/` service.
- Every combination of role changes and requests at the same moment.
