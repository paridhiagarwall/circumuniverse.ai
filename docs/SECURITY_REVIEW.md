# Security review

Scope: the backend as it stands on the `saas/circumuniverse` integration branch. Method: reading the code, writing negative tests for each claim, and running them. "Verified" means a test in `backend/tests` exercises it and passed in the last full run; everything else is stated as not verified. This is a code review, not a penetration test, and it was not done by an independent party.

## Verified by tests

| Area | Claim | Evidence |
|---|---|---|
| Tenant isolation | A user of workspace A cannot read, change or delete B's categories, products, price breaks, stock, HSN, suppliers, attributes, customer prices, customer profiles, orders, quotations, messages, invoices, credit notes, PDFs, carts, wishlists, addresses, reviews, attachments, settings, audit log or analytics, by id guessing or by sending a tenant id in the body. | `tenantIsolation.*`, `catalogueModels`, `pricing`, `tenantUniqueness` suites |
| Tenant resolution | The workspace comes from membership in the database; a forged `tenantId` in a token is ignored; no membership or a suspended tenant is refused on the next request. | `tenantContext` |
| Authorization | Every back-office route requires a specific permission of the caller's workspace role; the legacy `User.role` grants nothing. | `permissions`, `rbac` |
| Ownership | Only an owner grants or changes ownership; the last owner cannot be demoted; no self role change. | `permissions` |
| Platform admin | Platform admins have no standing tenant access; support access is a time-limited, reasoned, revocable, read-only grant that covers one tenant and is visible in that tenant's audit log; two factor at login. | `platformAdmin` |
| Plan limits | Limits are enforced centrally on products, imports, staff, customers, orders and AI; a lapsed/suspended subscription refuses new usage without deleting data. | `onboarding`, `aiScope` |
| Money | Prices are decided by the server (client prices ignored); the no-payment `/pay` endpoint is off in production; payment signatures are verified in constant time with the business's own secret; a payment is applied once however confirmations race or arrive; refunds cannot run twice. | `pricing`, `simulatedPayment`, `paymentsTenant`, `concurrency` |
| Secrets | Business payment secrets are AES-256-GCM encrypted, never returned, audited by field name only; saving is refused if the encryption key is not configured. | `paymentsTenant` |
| AI | The model sees only the caller's own profile and the workspace name; injected attempts to change role/email/tenant/password are ignored; draft output is validated and applied by a human through normal validation; usage is metered and limited per tenant. | `aiScope` |
| Input | Order statuses and manual payment statuses are validated against allowed values and a transition table. | `orderState` |
| Static guard | No application code creates a tenant-owned row without stating its tenant. | `tenantWriteGuard` |
| CORS | Unlisted origins get no CORS headers. | `corsPreflight` |

## Findings fixed during this work

1. **Critical (existing in production):** `POST /api/orders/:id/pay` marked an order Paid with no payment; fixed on `main` (PR #328), off in production.
2. Admin could set any order status string, reopen a cancelled order, or set the refund payment states by hand; now validated.
3. Two admins could refund the same payment at once; the refund is now claimed atomically before the gateway call.
4. Duplicate or racing payment confirmations (and a missing webhook) could leave an order's payment out of step; now one idempotent routine with a unique payment record.
5. Country and currency were truncated before validation at workspace creation (found by a test).
6. CORS preflight responses were not cacheable (performance, not a vulnerability).

## Known gaps and risks (not fixed)

1. **JWT in `localStorage`** (XSS can read it). Moving to httpOnly cookies touches CORS, CSRF and the SPA; deferred (decision 7).
2. **Row-level security is not enabled.** Isolation relies on application code (scoped data access, a static guard, and tests). A missed query would leak; RLS would be a second line of defence and needs a connection-role decision.
3. **Unconverted reads.** A few reads in `orderNotifications`, `accountController` (account deletion by user id) and some child-table lookups by id are not tenant-filtered; they are keyed by ids that the scoped code has already validated, but this is reasoned, not proven for every path.
4. **Rate limits** are per IP and in memory, not per user or tenant, and not shared across instances.
5. **Audit log** is application-level insert-only; there is no database rule preventing update or delete.
6. **Webhook payload handling** follows Razorpay's documented events but was only tested against scripted payloads, never against Razorpay.
7. **Support access is read-only by blocking non-GET requests**; a GET route that had side effects would escape this (none is known; not audited route by route).
8. **Prompt injection** is mitigated by narrowing what the model sees and validating its output; the model itself was never called in tests, so its behaviour under attack is untested.
9. **Uploads**: attachments live in one bucket and are still addressed by public-style URLs (a signed-URL endpoint exists). Tenant-prefixed keys are not implemented.
10. **No external dependency audit beyond `npm audit`** in CI; no SAST/DAST was run.
11. **Dependency on one encryption key** (`APP_ENCRYPTION_KEY`); no rotation procedure exists.
12. Sensitive-log hygiene was not systematically reviewed (errors are logged with `console.error`).

## Recommendation

Do not describe this as "secure"; describe it as "isolation and money paths covered by negative tests, with the gaps above open". Before onboarding a real second business: enable RLS or at least add a tenant-isolation test for every new route (the pattern exists), decide on cookie sessions, and run an independent review.
