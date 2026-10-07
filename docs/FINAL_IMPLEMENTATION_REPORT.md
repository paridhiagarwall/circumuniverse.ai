# Final implementation report: SNE Platform to CircumUniverse

Branch: `saas/circumuniverse` (not merged to `main`). Every statement below says what was actually run. Where something was not run, it says so.

## Summary

The existing SNE automotive business is now Tenant 1 of a multi-tenant platform. Each business has its own catalogue, customers, orders, invoices, settings, payments keys, plan and storefront. The existing behaviour is preserved: the pre-existing test suites pass unchanged. **Production has not been migrated and `main` is untouched.**

## What was built (merged PRs into `saas/circumuniverse`)

| PR | Content |
|---|---|
| #318, #320 | `Tenant` table and `tenantId` on 25+ tenant-owned tables; per-tenant uniqueness (slugs, invoice numbers, settings, counters) |
| #319, #323 | Memberships, server-side workspace resolution (a forged token claim gains nothing), scoped data access, role-based permissions |
| #321, #322 | Catalogue, admin directory, orders, cart, quotations, invoices and customer modules scoped by tenant |
| #324 | Self-service workspaces, plans, subscriptions, entitlements (trial, grace, restricted, suspended) |
| #325 | Platform administration and time-limited, read-only support access |
| #326 | Tenant-scoped, metered AI (Circumly scope and product assistant) |
| #327 | Guard test: tenant-owned writes must state their tenant |
| #330 | Per-business payment keys (encrypted), idempotent settlement, webhook, safe refunds |
| #331 | Order state machine; central pricing with agreed customer prices |
| #332 | Suppliers, customer profiles, configurable product fields; concurrency tests |
| #333 | Migration rehearsal tooling and runbook, security review, test catalogue, traceability |
| #336 | `main` merged in (speed fixes, simpler Hindi, Devanagari product names) |
| #337 | Frontend: business sign-up, `/workspace/new`, `/platform` console, plan banner, workspace switcher |
| #338, #339 | Quotation Draft state (backend, admin UI); critical npm advisory fix (proxy-addr 2.0.8) |
| #340, #341, #342 | Storefronts: `Tenant.brand`, `/api/storefront/:slug`, `X-Tenant-Slug`, `/t/:slug` page, brand edit card |

Size against `main` at the time of writing: 165 files changed, 7,930 insertions, 466 deletions (`git diff --shortstat origin/main saas/circumuniverse`).

## Verification that was run

- Backend test suite (Vitest + Supertest): **75 files, 869 tests**, last full run before PR #340. One run in that session had a single failure, a transient `socket hang up` in `webPush.p0`; that file passed 3 of 3 when run alone. An earlier full run had one unidentified failure that did not repeat.
- Test files in `backend/tests`: 77 (including helpers).
- Lint (oxlint): exit 0. Frontend build: succeeds. Bundle budget: JS 1,438 kB of 1,600 kB, CSS 115 kB of 200 kB (last measured on the storefront frontend PR).
- CI on every merged PR: backend tests, frontend lint and build, dependency audit passed.
- Migrations `saas-01` to `saas-09`: each smoke-tested on a legacy-schema Postgres, including a second run to prove idempotence. The rehearsal script (`backend/scripts/rehearse-tenant-migration.sh`) passes on a good dump and fails on a bad one.
- Screens rendered with a scripted API and checked by eye, no console errors: `/workspace/new`, `/platform`, plan banner, `/t/:slug`, the brand edit card.

## What was not run or not verified

- The Playwright suite was not run, so end-to-end browser behaviour on the real backend is unverified.
- The migration was never rehearsed on a real production dump.
- Razorpay, email, WhatsApp/SMS and AI providers were never called with real credentials in tests.
- No load or performance test of the multi-tenant queries; no search-specific indexes were added.
- Hindi strings were written to the style rules but not reviewed by a native speaker.
- Support-access grants and brand editing have no screen for the platform side; they work through the API.

## Not implemented (see `REQUIREMENT_TRACEABILITY.md` for the full list)

Custom roles per tenant; onboarding checklist and AI-assisted onboarding; reserved vs available stock and backorder; saved or scheduled orders; customer groups and promotional or contract pricing; integer minor-unit money storage; billing provider and prices; AI assistants beyond product drafts; notification provider abstraction; backup failure alerts and a tested restore; custom domains; per-store sign-in page, emails and PDFs. Naming (PR #344): platform surfaces now say CircumUniverse (page title, manifest, sign-in page, assistant greeting, account and OTP emails, Razorpay default name, API banner). Order and support mail and the support-thread sender name use the business's own name, and the invoice header shows the seller's name instead of a hard-coded "SNE" (those were wrong for any second business). Left as "SNE" on purpose because they are Tenant 1's own identity: the top bar and footer shown on the main store (including its address and phone), the "SNE GET" help entry, the Tenant 1 row (`name: 'SNE'`), and technical identifiers.

## Known risks

- `tenantId` still has a transitional default (Tenant 1) on owned tables. `tenantWriteGuard` fails the test run when a write forgets its tenant, but the database itself would accept it.
- The storefront is path-based and remembers the store in `sessionStorage` for the visit; deep links to a product under `/t/:slug` are not supported.
- Trial expiry is computed at read time; there is no background job.

## Steps only the owner can do before merging to `main`

1. Rotate the production database password (Supabase); update `DATABASE_URL` on Render and `PROD_DATABASE_URL` in GitHub.
2. Take a dump of production and run `rehearse-tenant-migration.sh` against it; read the result.
3. Set `APP_ENCRYPTION_KEY`, `PLATFORM_ADMIN_EMAILS` and `RAZORPAY_WEBHOOK_SECRET` on Render.
4. Apply `saas-01` to `saas-09` to production (`npm run migrate apply --yes`), then merge `saas/circumuniverse` to `main`.
5. Add an UptimeRobot ping on `/health` (5 minutes); consider moving Render to Singapore.
