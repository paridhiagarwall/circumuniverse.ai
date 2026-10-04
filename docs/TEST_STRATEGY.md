# Test strategy

## What exists

- **Backend integration tests** (Vitest + Supertest, real Postgres, serial because they share one database): 73 files, 849 tests at the time of writing. They run in CI on every pull request, including pull requests into the `saas/circumuniverse` integration branch.
- **Frontend end-to-end tests** (Playwright, 21 specs): **not run in CI** and not run against the new branch. They can lag the UI.
- **Schema checks:** `schemaSync` fails if a model and `schema.sql` disagree, and `tenantFoundation` fails if a new model is neither global nor tenant-owned.
- **Static guard:** `tenantWriteGuard` fails if application code creates a tenant-owned row without stating its tenant.
- **Migration rehearsal:** `backend/scripts/rehearse-tenant-migration.sh` applies the real migrations to a restored copy of a database and checks counts, ownership, invoice counters and issued invoices.

## What the new tests are built on

1. **Two-tenant fixtures.** `createTenant` and `createUserIn` build an independent workspace with a subscription and users with chosen roles; the isolation suites walk each route with workspace A's token against workspace B's ids, query strings and bodies and expect "not found" or an empty list, and check that nothing in B changed.
2. **Negative first.** Each rule is tested from the side that must fail (forged claim, wrong role, over limit, bad signature, duplicate) as well as the side that succeeds.
3. **Concurrency with real parallel requests** (`Promise.all` against the live app) for stock, idempotent orders, payments, refunds, quotations, roles and statuses; assertions are on final state and the ledger, not on timing.
4. **Third parties are scripted.** Razorpay and the AI provider are replaced by scripted fakes that record what was asked of them. These tests prove what the server does with any answer; they cannot prove the real services behave as scripted.
5. **Migrations are exercised twice** (idempotency) on a database built from the old schema, outside Vitest, because the test database is built from the models and would hide raw-SQL problems.

## How to run

- Backend: `cd backend && npm test` (one run at a time; two simultaneous runs reset each other's database and fail spuriously, which happened once during this work and was mistaken for real failures until a clean re-run).
- Rehearsal: see `MIGRATION_PLAN.md`.
- Catalogue of new scenarios with real results: `TEST_CASES.md` (regenerated from the Vitest JSON report in `backend/.vitest/json/output.json`).

## Gaps

- No load, soak or large-import performance tests; no measured numbers exist.
- Playwright not run; no browser-level test of the new flows because the new flows have no UI yet.
- No test against real Razorpay, Ollama, SMTP or push services.
- No fuzzing, SAST or independent penetration test.
- Support-access read-only enforcement is by HTTP method, not audited per route.
