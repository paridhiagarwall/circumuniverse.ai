# Project audit (Phase 0): current state of SNE Platform

Status: Phase 0, read-only inspection. No application code was changed. Date of inspection: 2026-10-04, `main` at the commit after PR #315.

Every claim below comes from reading the repository on that date. Items marked **NOT YET VERIFIED** were not inspected or could not be confirmed from code alone.

## 1. Tech stack (verified from `package.json`, `backend/package.json`, configs)

| Layer | Discovered |
|---|---|
| Frontend | React 19.3, Vite 8.3, React Router 7, Tailwind CSS 4.3 (CSS-first, no config file), Radix Slot, Lucide, Sentry, `xlsx` 0.20.3, installable PWA (manifest + `public/sw.js`) |
| Backend | Node, Express 5.2, Sequelize 6.37, PostgreSQL, JWT + bcrypt, Razorpay SDK 2.9, Nodemailer, `web-push`, PDFKit, Multer, Pino, Sentry, `helmet`, `express-rate-limit` |
| Storage | Supabase Storage, one bucket (`requirement-attachments`); local disk `uploads/requirements` in dev/test |
| Hosting | Vercel (static SPA, rewrite to `index.html`), Render web service `sne-platform-api` (`rootDir: backend`), Supabase Postgres |
| AI | Ollama Cloud via `backend/utils/ollama.js`, default model `gpt-oss:120b` |
| Tests | Vitest + Supertest (54 files in `backend/tests`, about 468 `it(` calls), Playwright (21 spec files in `tests/`) |
| CI | `.github/workflows/ci.yml`: backend tests with coverage thresholds against a Postgres service, frontend lint + build + bundle budget, dependency audit of both packages. `backup.yml`: nightly `pg_dump` to a private Supabase bucket |

`render.yaml` declares `plan: free`. Which plan the live service actually runs on is **NOT YET VERIFIED**.

## 2. Architecture

```
React SPA (Vercel) --Bearer JWT--> Express API (Render) --Sequelize--> Postgres (Supabase)
                                      |-- Razorpay (orders + signature verify)
                                      |-- Supabase Storage (one bucket)
                                      |-- Ollama Cloud (Circumly)
                                      |-- SMTP, Web Push (VAPID)
```

Route mounting (`backend/app.js`): `/api/auth`, `categories`, `products`, `orders`, `cart`, `wishlist`, `addresses`, `push`, `circumly`, `admin`, `uploads`. Quotations are nested under `/api/orders/:orderId/items/:orderItemId/quotations`. There is a service layer only in the sense of `backend/utils/*` (settings, stock, price tiers, GST, charges, invoice PDF, audit log, notifications, push, email, Ollama); controllers contain most business logic.

Controller size (lines): `orderController` 1371, `authController` 551, `productController` 364, `circumlyController` 305, `adminController` 280, `quotationController` 259, `invoiceController` 202.

## 3. Data model (29 Sequelize models, 52 association calls in `models/index.js`)

Identity and session: `User`, `Session`, `PushSubscription`, `DeletedAccount`.
Catalogue: `Category`, `Subcategory`, `Product`, `ProductSpec`, `ProductPriceTier`, `ProductTax` (HSN), `ProductStock`, `StockMovement`.
Commerce: `CartItem`, `WishlistItem`, `Review`, `SavedAddress`, `Order`, `OrderItem`, `OrderCharge`, `OrderMessage`, `Timeline`, `Quotation`.
Finance: `Invoice`, `CreditNote`, `InvoiceCounter`.
Platform: `AppSetting`, `AdminAuditLog`, `CircumlyFeedback`.

Facts that matter for multi-tenancy:

- **No tenant concept exists anywhere.** No `tenantId` column on any model.
- `User.phone` and `User.email` are globally unique. `Product.slug`, `Category.slug` and `Subcategory.slug` are globally unique. `Product.sku` has no unique constraint.
- `AppSetting` is keyed by `key` alone (one global value per setting).
- `InvoiceCounter` is keyed by `(kind, fy)`, so invoice numbers are one global sequence.
- `AdminAuditLog` has `adminId`, `action`, `targetType`, `targetId`, `details`; no scope column.
- `User.role` is a single text column: `'user'` or `'admin'`. A "customer" is any `User` with role `user`. There is **no Customer, Supplier, Tenant, Membership, Plan or Subscription model**.
- Payments are columns on `Order` (`razorpayOrderId`, `razorpayPaymentId`, `paymentStatus`, `advance`). There is **no Payment table**.
- Product attributes are fixed columns (`brand`, `sku`, `minOrder`, `unitEn/Hi`) plus the free-form `ProductSpec` rows (`keyEn/keyHi/valEn/valHi`). `ProductSpec` is the closest thing to configurable attributes.
- Products are soft-deleted (`deletedAt`) so historical order lines keep resolving.
- `schema.sql` has 28 `CREATE TABLE` statements against 29 models. Why the count differs is **NOT YET VERIFIED**; the CI test `schemaSync.p0.test.js` passes.

## 4. User and authentication model

- Login issues a JWT carrying `id`, `tokenVersion` and `sessionId`. The SPA stores it in `localStorage` under `sne_token` (`src/contexts/AuthContext.jsx`). That is XSS-readable; cookie-based storage is not used.
- `protect` (`middleware/authMiddleware.js`) verifies the JWT, loads the `User`, compares `tokenVersion` (password change invalidates all tokens), then checks the `Session` row is not revoked and throttles `lastActiveAt` writes.
- Email OTP for verification and password reset (hashed, rate-limited); admin login adds a second OTP factor.
- Per-device sessions with revoke. Account deletion is done by support and creates a `DeletedAccount` retention record.

## 5. Authorization model

- One middleware: `admin` checks `req.user.role === 'admin'`. There are also inline checks: `role === 'admin'` or `userId === req.user.id` in `orderController`, `invoiceController`, `orderMessageController`, `quotationController`, `attachmentController`, `accountController`.
- Ownership is by `userId` on carts, orders, wishlist, addresses, reviews. There is no concept of "which business".
- Admin is global: every admin sees every order, customer, product and setting.
- Counting `Model.find*/create/update/destroy/count/sum` call sites in controllers: `orderController` 49, `authController` 16, `quotationController` 14, `categoryController` 11, `invoiceController` 10, `adminController` 9, `accountController` 9, `productController` 7, `cartController` 6, `reviewController` 5, others 4 or fewer (about 150 call sites). Each is a tenant-scoping decision point. Raw SQL and `sequelize.query` usage (for example trigram search in `productController`) is additional and **NOT YET COUNTED**.

## 6. Business modules (what exists)

- **Catalogue:** categories/subcategories/products with Hindi fields, search (trigram + `ILIKE`), related products, popular products, price breaks, HSN, stock with low-stock threshold, bulk import (CSV/Excel, 500 rows), Devanagari-name rule.
- **Pricing:** `backend/utils/priceTiers.js` picks the tier with the highest qualifying `minQty`; the server computes prices at order time. Only product-level tiers exist (no per-customer or per-group pricing).
- **Inventory:** `utils/stock.js` decrements in one guarded statement (`quantity >= n`), writes `StockMovement` rows, flags a product out of stock at zero. There is no reserved/available split and no backorder concept.
- **Cart and orders:** one cart; order type `now` (100% via Razorpay) or `later` (20% advance, 80% before the dispatch date, dispatch held until paid). Reschedule limited to 2. Edit before paying, customer cancel within an owner-set window, reorder, bulk status update (admin), refund.
- **"Order Later" here means advance payment against a dispatch date.** It is not a saved draft order, and nothing converts or executes a scheduled order automatically. This differs from the "Order Later" described in the transformation prompt (save, convert, reminder, scheduled execution). Flagged in `FEATURE_GAP_ANALYSIS.md`.
- **Status handling:** order and payment statuses are string values checked inline (`status === 'Pending'`, `paymentStatus === 'Payment Due'`, dispatch blocked unless paid). There is no state-machine module and no transition table.
- **Quotations:** per custom order item; versioned (`version`, `previousQuotationId`), `quotedAmount`, `adminNote`, `expiresAt`, statuses Provided/Accepted/Rejected/Expired/Superseded. No Draft state.
- **Custom requirements:** `OrderItem.type = 'custom'` with optional `attachmentUrl`; per-order message thread (`OrderMessage`).
- **Invoicing:** invoices are immutable snapshots (`seller`, `buyer`, `lines`, `tax` JSON) with gap-free per-financial-year numbers (atomic upsert on `InvoiceCounter`); CGST/SGST vs IGST by state code; PDF via PDFKit; `CreditNote` on refund.
- **Settings:** `utils/settings.js` defines groups (seller, cancellation, freight, loyalty, leadTime, legal, retention), validators and defaults; stored in `AppSetting`; public subset served at `/api/settings/public`.
- **Notifications:** email (SMTP) and Web Push, gated by `notificationPrefs`. `smsAlerts` is stored but inert. No WhatsApp/SMS.
- **Audit:** `AdminAuditLog` records admin actions only (via `utils/auditLog.js`).
- **i18n/themes:** `src/lib/i18nCore.js`, `i18n.jsx`, `src/locales/hi.js` (English + Hindi); 30 themes generated from `src/lib/themes.js`.

## 7. AI architecture (Circumly)

- `circumlyController.js` (305 lines) + `utils/ollama.js` + `src/components/CircumlyWidget.jsx`.
- Endpoints: `GET /api/circumly/status`, `POST /chat`, `POST/PATCH /feedback`, `POST /transcript`; rate limited, login required.
- The model proposes profile values; `utils/profileFields.js` validates and saves only whitelisted fields; one retry if rejected; transcript email always goes to the authenticated account's address.
- The user's name, company, GSTIN and address are sent to Ollama each turn (the widget discloses this).
- Context is **user-scoped, not tenant-scoped**. There is no usage metering, no per-feature limits, no tool/mutation confirmation layer. `CircumlyFeedback` stores thumbs ratings only.

## 8. Payment architecture

- `orderController`: `razorpay/create` creates (or reuses) one Razorpay order per SNE order; scheduled orders use Razorpay partial payments (`first_payment_min_amount`); `razorpay/verify` checks the HMAC signature server-side and updates the `Order`.
- **There is no Razorpay webhook handler.** Payment state changes only when the browser calls `razorpay/verify`. A customer who pays and closes the tab before verify runs is not reconciled automatically. This matters for the transformation's duplicate/delayed-webhook requirements.
- Razorpay is test-mode only. There is no separate record for SaaS billing (none exists yet).

## 9. Migration strategy

- `backend/scripts/*.sql` (29 scripts) applied in filename order by `scripts/migrate.js` + `migrationRunner.js` (each script in its own transaction, recorded in a tracking table). `status`, `apply --yes`, `baseline --yes`.
- Production runs `sequelize.sync({ alter: false })` (creates missing tables, never alters existing ones). New columns need a script.
- CI test `schemaSync.p0.test.js` compares models to `schema.sql`.
- Raw-SQL scripts are not exercised by the test database (it is built from the models), so each needs a manual smoke test on real Postgres.

## 10. Test coverage

- Backend: 54 test files covering auth, sessions, RBAC (`rbac`, `adminRoleManagement`), orders, payments/Razorpay, scheduling/refund, invoicing, quotations, stock, price breaks, settings, import, Circumly, push, notifications, search, migration runner, schema sync, i18n, and more. Tests share one Postgres database and run serially.
- E2E: 21 Playwright specs, including `isolation.spec.js` (3 tests). Playwright is not run in CI and the suite can lag the UI.
- Coverage thresholds in CI: statements 80, branches 70, functions 80, lines 80 (from `vitest.config.js`).
- **There are no tenant-isolation tests** (there is nothing to isolate yet). Existing "isolation" tests are user-to-user.

## 11. CI/CD and deployment

- Three required-by-habit CI jobs (backend, frontend, audit); merge-gating is not enforced (private free repo).
- Render auto-deploys `main` for `backend/`; Vercel auto-deploys the frontend. Backup workflow runs daily 20:00 UTC; failures are silent.
- Production environment variables are set by hand in dashboards (Render `sync: false` entries).
- Multi-instance behaviour is **NOT YET VERIFIED**; rate limiting is in-memory per instance.

## 12. Multi-tenant gaps (summary; detail in `FEATURE_GAP_ANALYSIS.md`)

No tenant, membership, role/permission tables; global admin; global uniqueness on slugs, settings, invoice counters; user-scoped AI; single storage namespace; no customer/supplier models; no plans, subscriptions, entitlements or usage records; no platform admin; no onboarding flow.

## 13. Security risks (observed today, independent of multi-tenancy)

1. JWT in `localStorage` (XSS exposure).
2. No payment webhook; reliance on browser callback.
3. Rate limits are per IP and in-memory.
4. Attachments: single flat bucket namespace; stored URLs are public-style (a signed-URL endpoint exists and works for both public and private buckets; whether the production bucket is currently public is **NOT YET VERIFIED**); product photos share the bucket.
5. Admin is all-powerful and global; no least-privilege roles.
6. Audit log covers admin actions only; it is not append-only at the database level (**NOT YET VERIFIED**).
7. Circumly sends personal data to a third-party model provider.
8. Backup failures are silent.

## 14. Migration risks for the transformation

1. Production already holds real data; every tenant column must be added additively (nullable, backfill, then constrain).
2. Global unique constraints (slug, email, phone, settings key, invoice counter) must change without breaking existing URLs or invoice numbering.
3. Historical invoices must not change; the invoice counter must continue Tenant 1's sequence unbroken.
4. About 150 controller call sites need tenant scoping; one missed query is a data leak.
5. The test database is built from models, so raw migration SQL needs separate verification against Postgres.
6. Existing JWTs carry no tenant; rollout must keep them valid or force a controlled re-login.

## 15. Legacy identifiers to keep (not renamed without cause)

Repository `sne-platform`; Render service `sne-platform-api`; Vercel project `sne-platform`; Supabase bucket `requirement-attachments`; localStorage keys `sne_token`, `sne_lang`, `sne_theme`; table names; migration filenames; `SNE` strings in code comments and test IDs. User-visible "SNE Platform" text (top bar, footer, auth page, emails, PDFs, locale strings) would move to CircumUniverse; see `SAAS_ARCHITECTURE.md` section 11.
