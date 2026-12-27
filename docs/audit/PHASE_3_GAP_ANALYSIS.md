# Phase 3 gap analysis

Checked on 27 December 2026 from code and running tests. The live status of each requirement is in [the matrix](REQUIREMENTS_TRACEABILITY_MATRIX.csv).

## State before Phase 3

All local suites passed. Suppliers could publish listings, answer inquiries and quote. Buyers could request, compare and accept quotations. Billing ran in a simulator and against offline provider fixtures.

## Defects found and fixed first

|Defect|Effect|Fix|
|---|---|---|
|The webhook rejected events of other products on the shared Razorpay account|Repeated failures could switch the webhook off|Unrelated events are acknowledged and change nothing|
|Refund events were not handled|A refund after settlement went unseen|One refund record for each payment, with a staff review|
|One old refund blocked later payments|A paying supplier could lose access|The hold applies to the refunded payment only|
|Grace could grow with each failed payment|Free service|Grace counts from the unpaid period end|
|A push could deploy the legacy application|Unplanned release|Git deployment is off in both Vercel files|
|Rate limits lived in one process|Limits fail on serverless hosting|Limits are shared in PostgreSQL|

## Infrastructure facts

- The existing Supabase project holds the legacy CircumUniverse application. It has 45 tables in `public`, row security on all of them, and no backups. Growth needs its own schema there, or another project.
- The Vercel account is on the Hobby plan. Its terms allow personal and non-commercial use only. No Growth project exists.
- The legacy one-time-code attempt counter still resets on a new code (`backend/controllers/authController.js:358`). The legacy application is not hosted now. Fix it before anyone hosts it again.

## Largest gaps

CRM pages, catalog detail, procurement edits, an inbox, staff roles, analytics, engagement automation and a workspace that can hold them. The specialist tasks in [the dependency list](../agent-team/TASK_DEPENDENCIES.md) cover each one.
