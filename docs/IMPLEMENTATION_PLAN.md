# Implementation plan

Status: proposal. Phase 0 (this audit) is complete; nothing from Phase 1 onward has started. Sizes are relative (S/M/L/XL); no calendar estimates are given because none can be defended before Phase 1 shows how much of the ~150 query sites are straightforward.

## 1. Scope reality check

The transformation prompt covers a multi-tenant data layer, RBAC, onboarding, configurable catalogue, customer/supplier models, pricing/inventory/order engines, a SaaS billing domain, an AI platform, storefronts, platform admin and 300 new test scenarios. That is a multi-month program for one engineer, and several parts (billing provider, tenant payments, storefront URLs, AI scope) depend on owner decisions. It should be delivered as many small PRs, each green in CI and deployable, never as one branch.

Recommended cut for "a second business can safely use it": Phases 1, 2, 3, 4, 5, 6 and a trial-only slice of 9, with the isolation suite. Phases 7, 8, 10 to 13 follow. Phase 14 and 15 run alongside from Phase 1.

## 2. Phases

Every phase ends with the gate: run the full backend suite and lint/build; fix critical failures; update docs; record migration changes, risks and incomplete work; verify existing behaviour (Order Now, advance-payment orders, invoicing, price tiers, stock, Circumly, Hindi, themes). No phase starts while a tenant-isolation, data-loss, payment or migration issue is open.

| Phase | Scope | Main deliverables | Exit criteria | Size |
|---|---|---|---|---|
| 0 | Audit | These five documents | Reviewed by owner; decisions in section 3 answered | done |
| 1 | Tenant foundation | `Tenant`, Tenant 1 bootstrap, `tenantId` added nullable to owned tables and backfilled, scoped-model helper, two-tenant test fixture, first isolation tests, per-tenant uniqueness, per-tenant invoice counter continuing Tenant 1 | Zero NULL `tenantId`, zero orphans, counts and invoice numbers unchanged, full suite green, isolation suite covers every existing route | XL |
| 2 | Membership and RBAC | `TenantMembership`, roles, permissions, `resolveTenant`, `requirePermission`; migrate `admin`/`user`; token carries tenant; platform role | No route uses the old `admin` check; escalation tests pass; old tokens handled | L |
| 3 | Self-service onboarding | Signup, workspace wizard, industry choice, trial subscription stub, checklist | A new business reaches a working empty workspace with no manual DB step | L |
| 4 | Catalogue, customers, suppliers | Industry templates, attribute tables, `Customer`, `Supplier`, tenant-scoped search/import | Automotive template works as data; no automotive-specific code branches | L |
| 5 | Pricing and inventory | Pricing service with precedence, customer/group prices, reserved stock, idempotent stock ops | Tier behaviour byte-identical for Tenant 1; concurrency tests pass | L |
| 6 | Cart and orders | Tenant-scoped cart/order, order state machine, per-tenant payment config, `Payment` table | Existing order tests pass unchanged apart from fixtures; invalid transitions rejected | L |
| 7 | Quotations and custom requirements | Draft state, tenant-scoped storage keys and signed URLs | Cross-tenant file and quotation access impossible | M |
| 8 | Finance | Tenant seller details/invoices/credit notes, Razorpay webhook with dedupe and out-of-order handling, refund guard tests | Webhook and refund edge-case tests pass; historical invoices untouched | L |
| 9 | Plans and entitlements | `Plan`, `Subscription`, `Entitlement`, `UsageRecord`, `BillingEvent`; entitlement service; billing provider integration last | Limits enforced centrally; downgrade keeps data; no link to customer payments | XL |
| 10 | AI platform | Tenant/permission-scoped context, usage metering, confirmation flow, assistants one at a time | Leakage and prompt-injection tests pass; over-limit refused | XL |
| 11 | Storefront and branding | Tenant public catalogue, branding settings, visibility rules | Guests see only published data of that tenant | L |
| 12 | Platform admin and dashboards | Tenant list/suspend, support grants, platform and tenant dashboards | Support access logged and time-bound | L |
| 13 | Security and performance | Full security review, rate limits per user/tenant, token storage decision, audit coverage, load measurements | `SECURITY_REVIEW.md` complete; measured numbers recorded | L |
| 14 | Testing and migration verification | Traceability, regression, migration rehearsal on a production copy | `TEST_CASES.md` with at least 300 meaningful scenarios, executed counts recorded | L |
| 15 | Production readiness | Backup alerting and restore drill, monitoring, deployment configuration, final report | `FINAL_IMPLEMENTATION_REPORT.md` with actual numbers and known limitations | M |

## 3. Decisions needed from the owner

1. **Storefront addressing.** Path (`/t/:slug`), subdomain (`:slug.circumuniverse.com`, needs a domain and wildcard DNS/Vercel setup), or custom domains later. Recommendation: path first, subdomains later.
2. **Customer login scope.** Does a customer register separately per tenant (same email can be a customer of two tenants) or once globally? Recommendation: one global identity, a customer membership per tenant.
3. **Tenant payments.** Each tenant brings its own Razorpay keys (money goes to the tenant), or CircumUniverse collects and pays out (that is a marketplace-style liability and regulatory scope). Recommendation: tenant's own keys.
4. **"Order Later".** Keep today's meaning (20% advance plus dispatch date), add true saved/scheduled orders, or both. The prompt describes the latter; the code has the former.
5. **Storage buckets.** Split product photos (public) from private attachments before tenant prefixing and signed-URL-only access.
6. **SaaS billing provider and pricing.** Razorpay Subscriptions, manual invoicing, or free-trial-only at first. Plan names, limits and prices are yours to set.
7. **Token storage.** Stay on `localStorage` bearer tokens for now, or move to httpOnly cookies (touches CORS, CSRF and the SPA).
8. **Hosting limits.** Confirm the Render plan and Supabase tier; multi-tenant load may need more than a free plan.
9. **Naming scope.** Confirm the legacy-identifier list in `PROJECT_AUDIT.md` section 15 and the user-visible strings to rebrand.
10. **Platform admin bootstrap.** Who is the first platform administrator, and how is that account created safely.

## 4. Proposed first pull requests (Phase 1)

1. Add `docs/` (this PR).
2. Migration: `Tenant` table, Tenant 1 row, `tenantId` nullable on owned tables, backfill, with row-count verification SQL and a smoke test on real Postgres. Code unchanged; old code keeps working.
3. `scoped()` helper plus two-tenant test fixture, applied to one read-only module (categories) with isolation tests, to prove the pattern.
4. Roll the helper across controllers module by module, each PR adding its routes to the isolation suite.
5. Tighten constraints (`NOT NULL`, composite uniques, per-tenant invoice counter), then a soak period before dropping old constraints.

## 5. Working rules

- Branch, PR, green CI, merge, confirm the production deploy; one concern per PR.
- Schema changes only through `backend/scripts/*.sql` and the migration runner; never `sync({ alter: true })`.
- Production data is backed up and counted before any migration step; destructive steps are separate, later releases.
- Truthfulness: a feature is reported implemented only when it works, tested only when tests ran, and secure only for the conditions actually validated.
