# Product requirements: CircumUniverse

Priority: **M** must (needed for a second tenant to be safe and usable), **S** should, **C** could (later). Phase refers to `IMPLEMENTATION_PLAN.md`. Each requirement gets test cases in `TEST_CASES.md` once its phase is planned in detail.

## Product statement

CircumUniverse is a self-service B2B ordering and business-management SaaS. A business signs up, configures its catalogue, customers, pricing, stock and payment settings, and receives orders without developer help. The existing automotive spare-parts and lubricants business is Tenant 1. It is a SaaS for independent businesses, not a marketplace.

## Functional requirements

### Tenancy and access
- **R-T1 (M, P1)** Every tenant-owned record belongs to exactly one tenant; no query returns another tenant's data.
- **R-T2 (M, P1)** Tenant context is derived on the server from authenticated membership; ids supplied by the client are never trusted.
- **R-T3 (M, P2)** Users join tenants through memberships with roles; a user can be a member of several tenants in the data model, one active at a time in the MVP.
- **R-T4 (M, P2)** Roles: owner, admin, manager, sales, inventory, finance, viewer, customer; permissions enforced in the backend for every protected route.
- **R-T5 (S, P2)** Custom roles per tenant.
- **R-T6 (M, P12)** Platform administrators manage tenants (list, search, suspend, reactivate), plans and flags, but see tenant data only through a time-bound, logged support grant.

### Onboarding
- **R-O1 (M, P3)** Self-service signup, email verification, workspace creation with business name, industry, country, state, city, address, tax details, currency, time zone.
- **R-O2 (M, P3)** A trial subscription is assigned and the owner membership created automatically.
- **R-O3 (S, P3)** Onboarding checklist guiding first product, customer and order.
- **R-O4 (S, P10)** AI-assisted onboarding on top of Circumly.

### Catalogue, customers, suppliers
- **R-C1 (M, P4)** Products, categories, subcategories, specs, images are tenant-owned; slugs unique per tenant.
- **R-C2 (M, P4)** Industry templates define configurable product fields; automotive is the first template, expressed as data.
- **R-C3 (M, P4)** Tenants can add, rename, hide and require fields.
- **R-C4 (M, P4)** Business customer model with contacts, addresses, groups, payment/credit terms.
- **R-C5 (S, P4)** Supplier model, private to the tenant.
- **R-C6 (M, P4)** Search (products, SKU, brand, customers, orders, quotations) is tenant-scoped and indexed.

### Pricing, inventory, orders
- **R-P1 (M, P5)** One pricing service; final price always computed on the server with documented precedence: customer price, group price, quantity tier, base price.
- **R-P2 (M, P5)** Existing quantity-tier behaviour is preserved exactly (highest qualifying minimum quantity).
- **R-P3 (M, P5)** Money handled without floating-point drift; negative or tampered values rejected.
- **R-I1 (M, P5)** Stock changes are atomic, ledgered and idempotent; concurrent buyers of the last unit cannot oversell.
- **R-I2 (S, P5)** Reserved vs available stock, release on cancel, optional backorder.
- **R-N1 (M, P6)** A documented order state machine with an enforced transition table.
- **R-N2 (M, P6)** Order Now and the current advance-payment "Order Later" keep working for every tenant.
- **R-N3 (S, P6)** True saved/scheduled orders if the owner chooses (decision 4).
- **R-Q1 (M, P7)** Quotation lifecycle Draft, Sent, Accepted, Rejected, Expired, Superseded with versioning.
- **R-Q2 (M, P7)** Custom requirements with attachments, admin response, messages; files tenant-scoped and served by signed URL.

### Finance
- **R-F1 (M, P8)** Per-tenant seller details, invoice numbering (gap-free per financial year, Tenant 1's sequence continues), GST split by state.
- **R-F2 (M, P8)** Invoices immutable after issue; corrections only by credit note.
- **R-F3 (M, P8)** Refund cannot exceed the refundable amount, duplicates are blocked, each refund has an accurate credit note.
- **R-F4 (M, P8)** Payment records and a verified Razorpay webhook; duplicate, delayed and out-of-order events are handled.
- **R-F5 (M, P9)** SaaS plans, subscriptions (trial, active, past due, cancelled, expired, suspended, grace), entitlements and usage records, fully separate from customer payments.
- **R-F6 (M, P9)** Downgrades restrict new usage but never delete data; upgrades restore access.

### AI
- **R-A1 (M, P10)** AI context is scoped to tenant, user and permissions; no cross-tenant data.
- **R-A2 (M, P10)** AI never fabricates figures; it states when data is unavailable.
- **R-A3 (M, P10)** High-impact actions (price, refund, cancel, stock, settings, subscription, delete, customer messaging) need explicit user confirmation and are audited.
- **R-A4 (M, P10)** Per-tenant AI usage metering with entitlement limits.
- **R-A5 (S, P10)** Product-description, import-mapping, analytics, order and quotation assistants, each with preview before applying.

### Surfaces
- **R-S1 (S, P11)** Tenant storefront with branding (name, logo, colours) and catalogue visibility rules.
- **R-S2 (S, P12)** Tenant dashboard and platform dashboard from real data only.
- **R-S3 (M, P3 to P12)** Every major screen has loading, empty, error, permission-denied and subscription-restricted states.
- **R-S4 (M, P1 to P11)** English and Hindi keep working; strings are not hardcoded; more languages possible later.
- **R-S5 (M, P11)** The existing theme system keeps working.

### Platform services
- **R-L1 (M, P13)** Audit events for login, role and permission changes, product/price/stock/order/quotation changes, refunds, invoices, settings, subscriptions, tenant suspension, exports, support access, destructive actions and important AI actions.
- **R-L2 (S, P13)** Notification provider abstraction; unsupported channels stay unsupported and say so.
- **R-L3 (M, P15)** Backup failure alerting and a tested restore procedure.

## Non-functional requirements

- **Security:** server-side authorization on every route; no secrets in logs; uploads validated; JWT/session handling reviewed (token storage decision); rate limits per user and tenant.
- **Data integrity:** all schema changes additive and idempotent through the migration runner; migration verified by row counts, orphan checks and invoice/stock reconciliation.
- **Performance:** pagination everywhere; indexes on `(tenantId, ...)`; measured, not assumed, under many tenants/products/orders and concurrent checkout. No performance claim without a measurement.
- **Observability:** structured logs with request id and tenant id (no customer personal data in metadata); Sentry context includes tenant id only.
- **Compatibility:** existing URLs, invoice numbers and order ids keep working; Tenant 1 has no special code paths.
- **Truthfulness:** documentation and reports separate implemented, partially implemented, tested, not tested, blocked and known limitations.
