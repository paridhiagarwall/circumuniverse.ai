# CircumUniverse SaaS architecture (proposed)

Status: design proposal from the Phase 0 audit. Nothing here is implemented. Facts about the current system are in `PROJECT_AUDIT.md`; this document says how to evolve it. Decisions that need the owner are listed in `IMPLEMENTATION_PLAN.md` section 3.

## 1. Principles

1. Evolve the running product. Tenant 1 is the existing automotive business, running on the same code paths as every other tenant.
2. Isolation is enforced on the server, from authenticated membership, never from a value the browser sends.
3. Expand, then contract: every schema change is additive and idempotent first; constraints tighten only after a verified backfill.
4. One mechanism per concern: reuse `utils/settings.js`, `utils/priceTiers.js`, `utils/stock.js`, the invoice snapshot model, `i18nCore`, the theme generator, the migration runner and Circumly rather than building parallel ones.
5. Not a marketplace. Each tenant runs its own catalogue and customers; nothing is shared between tenants.

## 2. Target shape

```
                       +------------------ Platform Admin (platform_role) ------------------+
                       | tenants, plans, entitlements, flags, usage, health, support access |
                       +--------------------------------------------------------------------+
Browser --JWT(userId, sessionId, tenantId)--> API
                                               |  protect -> resolveTenant -> requirePermission
                                               |  every query via tenant-scoped data access
                                               v
 Tenant A rows | Tenant B rows | ...  (same Postgres, tenantId on every owned table)
```

## 3. Identity, membership, roles

New tables:

| Table | Key columns | Notes |
|---|---|---|
| `Tenant` | id, slug (unique), name, status (`trial`/`active`/`suspended`/`closed`), industryTemplateId, currency, timezone, country, createdAt | slug used in storefront URLs |
| `TenantMembership` | id, userId, tenantId, roleId, status, joinedAt; unique (userId, tenantId) | a user may belong to several tenants later; MVP enforces one active tenant |
| `Role` | id, tenantId (null for system roles), key, name | system roles: owner, admin, manager, sales, inventory, finance, viewer, customer |
| `Permission` / `RolePermission` | permission key (`product.write`, `order.refund`, ...) | enforced in the backend only |
| `PlatformRole` | column `User.platformRole` (`null` or `platform_admin`) | separate from tenant roles |
| `SupportAccessGrant` | id, platformUserId, tenantId, reason, grantedBy, expiresAt, revokedAt | platform staff see tenant data only through an active, logged grant |

`User` stays the global identity (email and phone remain globally unique, because identity is global). The current `User.role` column (`user`/`admin`) is migrated to memberships and then ignored.

Customers versus team: a tenant's buyers are `Customer` records (business name, GSTIN, group, payment terms, contacts, addresses) that may be linked to a portal login through a `TenantMembership` with the `customer` role. Team members have non-customer roles.

## 4. Tenant resolution and authorization flow

1. `protect` (existing): verify JWT, `tokenVersion`, `Session`.
2. `resolveTenant` (new): read the active `tenantId` from the token, then load the `TenantMembership` for `(userId, tenantId)` and the tenant's status in the same request. A token whose membership is gone or revoked fails with 401/403 on the next request. A client may request a switch only to a tenant where it has a membership.
3. `requirePermission('order.refund')` (new): replaces `admin` and the inline `role === 'admin'` checks. Permissions come from the membership's role.
4. `requireEntitlement('bulk_import')` (new): asks the entitlement service (section 8).
5. Controllers receive `req.tenant` and `req.membership`. Request bodies and query strings are never trusted for tenant or ownership fields.

Public storefront routes resolve the tenant from the URL (`/t/:slug/...` or a subdomain, see the open decision) and expose only what that tenant has published.

## 5. Tenant-scoped data access

About 150 `Model.find*/create/update/destroy` call sites in controllers plus raw SQL must become tenant-safe. Proposed approach, in order of strength:

1. **Scoped model helper (required).** `scoped(req, Model)` returns a Model wrapper that injects `where: { tenantId }` on reads and sets `tenantId` on writes; controllers stop importing bare models for tenant-owned tables. A lint rule (or a test that greps controllers) fails on bare tenant-table access.
2. **Composite uniqueness.** Slugs, SKUs, invoice counters and setting keys become unique per tenant: `(tenantId, slug)`, `(tenantId, kind, fy)`, `(tenantId, key)`.
3. **Postgres Row-Level Security (defence in depth, later phase).** Set `app.tenant_id` with `SET LOCAL` inside each request transaction and add RLS policies. This needs the backend to connect with a role that does not bypass RLS; the Supabase service role does, so this requires a connection-role decision. It is a safety net, not the primary control.
4. **Isolation tests.** A fixture creates Tenant A and B with a full object graph; a parameterised test walks every route with A's token against B's ids, query strings and bodies and expects 404/403. New routes must be added to the table or the suite fails.

Tenant-owned tables (get `tenantId NOT NULL`, indexed): Category, Subcategory, Product, ProductSpec, ProductPriceTier, ProductTax, ProductStock, StockMovement, CartItem, WishlistItem, Review, SavedAddress, Order, OrderItem, OrderCharge, OrderMessage, Timeline, Quotation, Invoice, CreditNote, InvoiceCounter, AppSetting (tenant scope), AdminAuditLog (rename concept to `AuditEvent`), CircumlyFeedback, PushSubscription (per membership), plus new Customer, Supplier and attribute tables. Global tables: User, Session, DeletedAccount (per tenant retention rules apply when it is processed), Plan, platform settings.

## 6. Industry templates and configurable attributes

- `IndustryTemplate` (key, name, version), `IndustryField` (templateId, key, labelEn/labelHi, type, options, required, filterable).
- `TenantFieldConfiguration` (tenantId, fieldKey, label override, required, visible, sortOrder) copied from the template at onboarding and editable.
- `ProductAttributeDefinition` / `ProductAttributeValue` (productId, definitionId, value) replace adding columns. Existing `ProductSpec` rows are the starting point; `brand` and `sku` stay as first-class columns.
- The automotive template is data (fields: make, model, variant, year, engine, part number, viscosity, pack size), seeded by a migration. No `if (automotive)` in code.

## 7. Pricing, inventory, orders

- **Pricing service** (`utils/pricing.js`, new, wrapping the existing tier logic). Precedence to implement and document: customer-specific price, customer-group price, quantity tier, base price (promotions and contract pricing reserved as later slots). All decimals use integer minor units or fixed-precision math. The cart stores a reference, not a trusted price; checkout recomputes.
- **Inventory service** (extends `utils/stock.js`): keep the guarded atomic decrement; add reserved quantity and release on cancel; every change writes a `StockMovement`; operations take an idempotency key where retried.
- **Order state machine** (`utils/orderState.js`, new): one table of allowed transitions, used by every controller and by bulk update. Initial table is derived from today's inline rules so behaviour does not change.
- **Order Later** needs a product decision (open decision 4): keep the current meaning (advance plus dispatch date) or add true scheduled/draft orders.
- **Quotations**: add the Draft state; everything else already exists.

## 8. SaaS billing, plans, entitlements (separate from customer payments)

New tables: `Plan` (key, limits JSON, price), `Subscription` (tenantId, planId, status `trial|active|past_due|cancelled|expired|suspended`, trialEndsAt, currentPeriodEnd), `Entitlement` (derived per tenant: key, limit), `UsageRecord` (tenantId, metric, quantity, at, meta), `BillingEvent` (tenantId, type, providerRef, payload). These never reference `Order` or `razorpayOrderId`.

Entitlement service: `can(tenant, key)` and `limit(tenant, key)`; controllers ask it, never read plan names. A downgrade only blocks new usage; data is never deleted. Customer payments keep the existing Razorpay order flow, but with a per-tenant payment configuration (decision 3), and gain a `Payment` table plus a verified webhook so state does not depend on the browser.

## 9. Settings

Three layers using the existing definitions in `utils/settings.js`: platform (global, platform admins), tenant (`AppSetting` with `tenantId`), user (preferences). Same validators, defaults and `public` flag; each write is audited.

## 10. AI layer (Circumly evolves, keeps its identity)

- Context builder takes `(tenantId, userId, permissions)` and returns only data that user may read; every tool the model can call goes through the same permission and entitlement checks as the REST API.
- Read tools first (products, orders, stock, analytics summaries). Mutating tools return a proposed change that the user must confirm in the UI; the server applies it with the confirming user's permissions and audits it.
- `AiUsage` records (tenantId, userId, feature, model, tokens if provided, status, at) feed the entitlement limit; over-limit requests are refused before calling the provider.
- When data is unavailable the assistant must say so; prompts forbid inventing figures.
- Existing guarantees stay: server-side validation, whitelisted profile fields, transcript only to the account's own email.

## 11. Branding and legacy identifiers

Customer-facing strings move from "SNE" to "CircumUniverse" in the UI, emails, PDFs and locale strings through one constant, with the tenant's own business name shown on tenant surfaces. Kept as legacy (documented, not renamed): repository, Render and Vercel service names, bucket name, `sne_*` localStorage keys (a one-release read-old/write-new shim if they change), table names, migration filenames.

## 12. Storage

Object keys become `tenants/{tenantId}/{kind}/{uuid}.{ext}`; existing objects are copied or referenced through a `legacyPath` mapping for Tenant 1. Reads go through signed URLs after a tenant and permission check. Product photos and private attachments should live in separate buckets (decision 5).

## 13. Audit

`AdminAuditLog` becomes `AuditEvent` with `tenantId` (null for platform events), `actorUserId`, `actorType`, `action`, target, before/after summary, request id. Add events for login, role changes, price, stock, settings, refunds, exports, subscription changes and support access. Insert-only at the application level; restrict UPDATE/DELETE with a database role or trigger (to be verified).

## 14. Migration approach

1. Back up (existing workflow plus a manual dump); record row counts and checksums.
2. Create `Tenant`, `TenantMembership`, `Role` tables; insert Tenant 1 and map existing `admin` users to owner/admin and `user` users to customers.
3. Add `tenantId` nullable to each owned table; backfill Tenant 1; verify zero NULLs and zero orphans; then `SET NOT NULL`, add composite uniques and indexes.
4. Keep the old unique constraints until the new composites exist, then drop them.
5. Verify: row counts equal, every order/invoice/stock row has the tenant, invoice numbers continue, a full test run passes.
6. Rollback: the additive columns can be ignored by the old code, so rollback is "deploy previous code"; destructive steps (dropping old constraints and `User.role`) happen in a later release after a soak period.

Every script goes through `scripts/migrate.js`, and each gets a manual smoke test on real Postgres because the test database is built from models.

## 15. Deployment impact

Render free/starter limits, Supabase connection pooling and storage quotas must be re-checked against multi-tenant load (**NOT YET VERIFIED**). New environment variables expected: billing provider keys, platform admin bootstrap, AI provider settings. In-memory rate limits need a shared store (or per-tenant, per-user limits) if the API ever runs more than one instance.
