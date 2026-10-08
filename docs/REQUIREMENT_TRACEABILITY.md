# Requirement traceability

Status values are literal: **Implemented** (works end to end in the backend and has passing automated tests), **Partial** (some of the requirement works; the gap is named), **Not implemented**. "Backend only" means there is no screen for it yet. Test files are in `backend/tests`; the per-scenario list is `TEST_CASES.md`. "Tested" always means an automated test ran and passed in the last full run (78 files, 896 tests; one run had a transient `socket hang up` in the web-push test, which passes alone); it does not mean tested against real third-party services.

| Req | Requirement (short) | Status | Evidence / gap |
|---|---|---|---|
| R-T1 | Tenant-owned rows, no cross-tenant reads | Implemented | `tenantFoundation`, `tenantIsolation.*`, `tenantUniqueness`, `tenantWriteGuard`, `catalogueModels`, `pricing` |
| R-T2 | Tenant from server-side membership | Implemented | `tenantContext` (forged claim, revoked, suspended) |
| R-T3 | Memberships and roles; one active workspace | Implemented | `tenantContext`, `onboarding` (switching). Several memberships per user exist in the model |
| R-T4 | Roles and permissions enforced in the backend | Implemented | `permissions`, `rbac` (static role table) |
| R-T5 | Custom roles per tenant | Implemented | a workspace defines named roles as permission lists (`/api/admin/roles`); a member holds one through role `custom` + `roleId`; nobody can grant or assign more than they hold; delete refused while in use; another workspace's role is unusable (`customRoles`). Custom Roles screen and a role picker on the User Roles page |
| R-T6 | Platform admin with controlled support access | Implemented (console screen for tenants/plans/status; support-access grants are API only) | `platformAdmin` |
| R-O1 | Self-service signup and workspace creation | Implemented (sign-up checkbox and `/workspace/new` screen) | `onboarding` |
| R-O2 | Trial assigned, owner created | Implemented | `onboarding` |
| R-O3 | Onboarding checklist | Implemented | six first steps worked out from real data (business details, category, product, storefront look, teammate, first order); card on the Admin page, hidden when done; `setupChecklist` |
| R-O4 | AI-assisted onboarding | Not implemented | Circumly completes a customer's profile only |
| R-C1 | Catalogue tenant-owned, per-tenant slugs | Implemented | `tenantIsolation.*`, `tenantUniqueness` |
| R-C2 | Industry templates as data | Implemented | automotive template of fields and categories; `catalogueModels`, `onboarding` |
| R-C3 | Tenant edits fields (rename, hide, require, add, remove) | Implemented (API only) | `catalogueModels` |
| R-C4 | Business customer model | Partial | customers stay users with a `customer` membership plus `CustomerProfile` (terms, credit limit, notes). Contacts, communication history and credit enforcement are missing |
| R-C5 | Suppliers, private | Implemented (API only) | `catalogueModels` |
| R-C6 | Tenant-scoped, indexed search | Partial | products, orders (admin), customers, users are tenant-scoped; quotation and supplier-product search are not; no search-specific indexes were added |
| R-P1 | One pricing service with documented precedence | Partial | agreed customer price, then customer-group percentage discount, then quantity breaks (only when lower), then base price. Promotional and contract-period pricing are not implemented; `pricing`, `customerGroups`. Prices shown in the catalogue are still the base price; the group or agreed price is applied when the order is placed |
| R-P2 | Quantity-break behaviour preserved | Implemented | `pricing`, `priceBreaks` |
| R-P3 | Money without drift; tamper rejected | Partial | server decides prices and rounds to paise; client prices ignored (tested). Amounts are still stored as floating point, not integer minor units |
| R-I1 | Atomic, ledgered stock; no oversell | Implemented | `concurrency`, `stockTracking` |
| R-I2 | Reserved vs available, backorder | Not implemented | |
| R-N1 | Order state machine | Implemented | `orderState` |
| R-N2 | Order Now and advance-payment Order Later keep working | Implemented | the pre-existing order, payment and scheduling suites pass unchanged |
| R-N3 | Saved/scheduled orders | Not implemented | decision 4 |
| R-Q1 | Quotation lifecycle incl. Draft | Implemented | Draft (staff-only, edited in place), send-to-publish, Provided/Accepted/Rejected/Expired/Superseded; accept/reject are atomic (`concurrency`, `quotationDraft`). Admin screen has Save draft |
| R-Q2 | Custom requirements, tenant-scoped files | Partial | order and attachment links are tenant-scoped (`tenantIsolation.orders`); object keys are not tenant-prefixed and the bucket is shared |
| R-F1 | Per-tenant seller details, numbering, GST | Partial | per-tenant settings and invoice sequence, GST by state (existing); no UI to preview a first invoice; HSN existing |
| R-F2 | Invoices immutable | Implemented | `invoicing` (pre-existing snapshots) |
| R-F3 | Refund guards and credit notes | Implemented | `paymentsTenant`, `scheduling_refund`, `invoicing` |
| R-F4 | Payment records, verified webhook, duplicates/out-of-order safe | Implemented (scripted gateway) | `paymentsTenant`. Never tested against real Razorpay |
| R-F5 | SaaS plans, subscriptions, entitlements, usage | Partial | data model, enforcement, manual management; no billing provider, no prices, trial expiry is computed on read (no scheduler, no dunning) |
| R-F6 | Downgrade never deletes data | Implemented | `onboarding` |
| R-A1 | AI scoped to tenant, user, permissions | Implemented | `aiScope` |
| R-A2 | AI never fabricates figures | Partial | prompts forbid it and outputs are validated; the model was never called in tests |
| R-A3 | Confirmation for high-impact AI actions | Not applicable yet | no AI action changes anything but the caller's own profile fields; no mutation framework was built |
| R-A4 | Per-tenant AI metering and limits | Implemented | `aiScope` |
| R-A5 | AI assistants | Partial | product-draft assistant only (no import, analytics, order or quotation assistants) |
| R-S1 | Tenant storefront and branding | Partial | `/t/:slug` page, public `GET /api/storefront/:slug`, per-store catalogue via `X-Tenant-Slug`, brand tagline/colour/logo with an edit card (`storefront`). Not done: custom domains, per-store customer sign-in page, store-specific emails and PDFs, product-page deep links under `/t/:slug` (the catalogue stays on `/catalogue` and remembers the store for the visit) |
| R-S2 | Tenant and platform dashboards | Partial | `/platform` console (summary, tenant search, plan change, suspend/reactivate) and the existing admin summary; no per-tenant usage dashboard |
| R-S3 | Loading/empty/error/restricted states | Not verified | the frontend was not changed for the new flows |
| R-S4 | English and Hindi | Implemented for existing screens | new APIs return English messages; there are no new screens to translate |
| R-S5 | Themes preserved | Implemented | untouched |
| R-L1 | Audit events | Partial | settings, products, prices, stock, orders, refunds, roles, workspace, platform and support actions are audited; logins, exports and AI actions are not |
| R-L2 | Notification provider abstraction | Not implemented | |
| R-L3 | Backup failure alert, tested restore | Not implemented | the migration rehearsal restores a dump into a scratch database, which is a partial restore drill |

## Non-functional

| Item | Status |
|---|---|
| Additive, idempotent migrations through the runner | Implemented; rehearsed on a legacy-schema copy (`MIGRATION_PLAN.md`) |
| Performance under load | **Not measured.** No load test was run; no performance claim is made. A latency analysis of the live site led to real fixes on `main` (PR #329) |
| Security review | Done as a code review with tests; see `SECURITY_REVIEW.md` for gaps |
| Compatibility | Existing API shapes preserved (login, `/auth/me`, roles `admin`/`user`); Playwright suite **not run** against the new branch |
