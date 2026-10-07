# Feature gap analysis

Legend: **Exists** works today and is kept; **Partial** exists but needs change; **Missing** does not exist. Effort is relative (S/M/L/XL), not a time estimate. Evidence is in `PROJECT_AUDIT.md`.

## Multi-tenancy and access

| Capability | Today | Gap | Effort |
|---|---|---|---|
| Tenant entity, status, slug | Missing | New table, bootstrap Tenant 1 | M |
| Tenant ownership of ~25 tables | Missing | `tenantId` on each, backfill, composite uniques, indexes | XL |
| Tenant resolution in requests | Missing | `resolveTenant` middleware, token carries `tenantId`, membership re-checked per request | M |
| Tenant-scoped data access | Missing | Scoped model helper across ~150 call sites plus raw SQL | XL |
| Membership and roles | Partial (`User.role` user/admin) | `TenantMembership`, `Role`, `Permission`; replace `admin` middleware and inline checks | L |
| Platform admin | Missing | `platformRole`, tenant list/suspend, support-access grants | L |
| Tenant isolation tests | Missing | Two-tenant fixture and route-walking suite | L |
| Defence-in-depth RLS | Missing | Needs connection-role decision | M |

## Customers, suppliers, catalogue

| Capability | Today | Gap | Effort |
|---|---|---|---|
| Business customer model | Missing (a customer is a `User`) | `Customer`, contacts, groups, payment/credit terms | L |
| Suppliers | Missing | `Supplier`, contacts, supplied products, supplier price, private to tenant | M |
| Categories, subcategories, products | Exists | Add tenant, per-tenant slug uniqueness | M |
| Configurable attributes | Partial (`ProductSpec`, fixed columns) | Attribute definitions/values, industry templates, tenant field configuration | L |
| Product search | Exists (trigram, typo tolerant) | Tenant-scope the queries and indexes | M |
| Bulk import | Exists | Tenant-scope; AI-assisted mapping later | M |
| Soft delete, HSN, Hindi fields | Exists | Keep | S |

## Pricing, inventory, orders

| Capability | Today | Gap | Effort |
|---|---|---|---|
| Quantity price tiers | Exists (`utils/priceTiers.js`) | Wrap in central pricing service | S |
| Customer-specific and group pricing | Missing | Tables, precedence rules, admin UI | L |
| Pricing safety (decimals, tamper) | Partial (server recomputes at order time) | Audit for float math; remove client-trusted values; test tamper cases | M |
| Stock decrement and ledger | Exists (atomic guarded statement, `StockMovement`) | Tenant scope | S |
| Reserved/available stock, release on cancel, backorder | Missing | Reservation columns and flows | L |
| Order state machine | Missing (inline string checks) | Transition table used everywhere | M |
| Order Now | Exists | Tenant scope, per-tenant payment config | M |
| Order Later | **Different meaning** (advance + dispatch date, no auto-execution) | Decide: keep as is, or add drafts/scheduled execution/reminders | M to L |
| Customer edit/cancel/reorder, bulk status, refunds | Exists | Tenant scope, permissions | M |
| Quotations | Draft state done (staff-only draft, send to publish); tenant scope done | Draft UI in the admin screen | S |
| Custom requirements and attachments | Exists | Tenant-scoped storage keys, signed URLs | M |
| Order messages, timeline | Exists | Tenant scope | S |

## Payments, billing, finance

| Capability | Today | Gap | Effort |
|---|---|---|---|
| Razorpay order create/verify, partial payments | Exists | Per-tenant keys/config | M |
| Razorpay webhook | **Missing** | Verified webhook, dedupe, out-of-order handling | M |
| Payment record | Missing (columns on `Order`) | `Payment` table, retry/failure states | M |
| Refund and credit note | Exists | Tenant scope; verify duplicate-refund guards | S |
| Invoice snapshots, GST split, PDF | Exists | Tenant seller details, per-tenant counters (continue Tenant 1's sequence) | M |
| SaaS plans, subscriptions, entitlements, usage, billing events | Missing | New domain, billing provider integration, grace/dunning | XL |
| Separation of SaaS billing from customer payments | n/a | Enforced by separate tables and code | S |

## AI, notifications, platform services

| Capability | Today | Gap | Effort |
|---|---|---|---|
| Circumly onboarding assistant | Exists | Keep; move to tenant-aware context | M |
| AI context scoping (tenant + permissions) | Missing (user-scoped) | Context builder, tool permission checks | L |
| AI usage metering and limits | Missing | `AiUsage`, entitlement enforcement | M |
| AI mutations with confirmation | Missing | Proposal/confirm flow, audit | L |
| AI product, import, analytics, order, quotation assistants | Missing | Build progressively on the same layer | XL |
| Email and Web Push | Exists | Tenant branding and sender; provider abstraction | M |
| SMS / WhatsApp | Missing (on hold, paid) | Interface only; stay honestly unsupported | S |
| Audit log | Partial (admin actions only) | Tenant/platform events, wider coverage, insert-only | M |
| Settings | Exists (global) | Tenant and user layers | M |
| i18n (en/hi), themes | Exists | Add tenant strings; per-tenant branding colours | M |
| Storage | Partial (one flat bucket) | Tenant-prefixed keys, bucket split, signed URLs | M |

## Product surfaces

| Capability | Today | Gap | Effort |
|---|---|---|---|
| Self-service signup and workspace creation | Missing (signup creates a customer of the single business) | Registration, workspace wizard, industry choice, onboarding checklist | L |
| Marketing site | Missing | Public landing and pricing | M |
| Tenant dashboards and analytics | Partial (customer dashboard and admin summary) | Tenant dashboard from real data | M |
| Platform dashboard | Missing | Tenant, plan, usage, health metrics | M |
| Team management and role UI | Partial (role switch by admin) | Invites, role assignment, permissions UI | L |
| Storefront with tenant branding | Missing | Tenant-scoped public catalogue, branding settings | L |
| Subscription-restricted UI states | Missing | Upgrade prompts, read-only modes | M |

## Cross-cutting

| Capability | Today | Gap | Effort |
|---|---|---|---|
| Token storage | `localStorage` | Consider httpOnly cookie sessions | M |
| Rate limiting | Per IP, in memory | Per user/tenant, shared store | M |
| Backups | Nightly, silent failures | Failure alert, documented and tested restore | S |
| CI | Exists | Add isolation, migration-verification, security suites | M |
| Performance evidence | Not measured | Load tests for many tenants/products/orders (measure first) | M |

## Risks that cut across rows

1. A single unscoped query leaks data between tenants, so the scoped-access helper and isolation suite must land before any second tenant exists.
2. Changing global unique constraints without breaking current URLs and invoice numbering needs careful expand/contract.
3. Billing is a new financial domain with its own failure modes; start with manual/trial plans and add a provider after the data model is proven.
