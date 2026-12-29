# CircumUniverse

## Growth pilot on rebuild/growth

The standalone industrial sourcing app lives in growth/ and backend/growth/. All operations stay local. Only use synthetic data. Existing root npm scripts still launch the legacy app.

From a fresh checkout with Node 26, PostgreSQL 17 tools, Bash and OpenSSL on PATH, run as a non-root user with port 4317 available.

```sh
npm ci --ignore-scripts
npm ci --prefix backend/growth --ignore-scripts
bash growth/local.sh
```

Open http://127.0.0.1:4317 for the website, or http://127.0.0.1:4317/app/ for the workspace. The launcher prints a private password file path for all seeded accounts. Try buyer@example.test, owner@example.test, vendor@example.test, admin@example.test or ads@example.test. Use separate browser profiles for different roles. Each start provisions a new private database. Ctrl+C stops the server and database. Data and the local password remain under the printed temporary directory and may disappear on reboot.

Optional synthetic transactions on a freshly launched sandbox, once only, from a second terminal. Substitute the private directory printed by the launcher.

```sh
export PGHOST=/tmp/circum.REPLACE_ME PGDATABASE=growth NODE_ENV=development
export DEMO_PASSWORD="$(cat "$PGHOST/pass")" GROWTH_MFA_SECRET="$(cat "$PGHOST/mfa")" GROWTH_MAILBOX="$PGHOST/mail"
node backend/growth/history.js
```

Admin and advertising accounts require a rotating code from their independently generated demo factor. All signed-in users can manage optional MFA in Account security. Enrollment shows one-use recovery codes and revokes existing sessions. See [login and recovery](docs/deployment/OPERATIONS_RUNBOOK.md). Confirm new accounts using the private local mailbox before admin review.

[Demo walkthrough](docs/deployment/DEMO.md) · [Status](PROJECT_STATUS.md) · [Test evidence](docs/qa/RESULTS.md) · [API](docs/api/README.md) · [Release blockers](BLOCKERS.md)

## Legacy application

A universal B2B bulk-ordering platform for sellers of any physical product or service, anywhere — product catalogue, cart-based checkout with GST handling, and a lightweight quotation flow for products not in the catalogue. New customers are onboarded by **Circumly**, an in-app AI assistant, and can choose from 30 colour themes and between English and Hindi. The owner configures business rules (GST invoicing, freight, cancellation, discounts, legal text) from an admin screen; nothing changes behaviour until they are set.

**Historical endpoints, availability unverified** [sne-platform-nu.vercel.app](https://sne-platform-nu.vercel.app) · API: [sne-platform-api.onrender.com](https://sne-platform-api.onrender.com) *(repo is private — request access for a demo login)*

## Docs

- [BRD](BRD.md) — business requirements
- [PRD](PRD.md) — product requirements
- [ARCHITECTURE](ARCHITECTURE.md) — system diagram

## Problem statement

Small and mid-size sellers of products or services typically take orders through informal phone/WhatsApp channels with no catalogue to browse, no price transparency, no order history, and no way to track what's been paid vs. what's still owed. That means orders coming in ad hoc with no structured record of GST status, payment state, or dispatch timing.

CircumUniverse replaces that with a structured, self-serve ordering flow — while still accommodating the reality that not everything a customer wants is in a fixed catalogue (the **custom requirement** flow exists specifically for that gap, not as a lesser version of the catalogue flow).

## Target users

- **Customer** — a business buying products or services in bulk from a seller on the platform, usually GST-registered for their own resale. Needs: browse/search a catalogue, order now or reserve stock for later with a smaller upfront payment, track exactly what's paid vs. due, and request something that isn't in the catalogue.
- **Admin** (internal team) — manages the catalogue (products/categories), prices custom requirements as quotations, updates order status as it moves through fulfillment, and needs visibility across all customers' orders. Gated behind email-OTP two-factor login, separate from the customer login path.

## Key product decisions (and why)

These are decisions made and reasoned through during development — not aspirational claims:

- **GST is added at checkout, never deducted.** A GST-registered business claims it back later via Input Tax Credit on their own GST return; the app has no mechanism to discount it at time of sale, and shouldn't.
- **The 20%/80% scheduled-order split uses Razorpay's Orders API partial payments, not a mandate/e-mandate/UPI Autopay.** A mandate exists to charge a customer who *isn't* present; here the customer is present and actively completing each payment themselves, so a recurring/auto-debit mechanism would be the wrong tool.
- **A scheduled order that misses its 80%-due date is held, never auto-cancelled or auto-charged.** Enforced server-side: an admin cannot mark an order `Dispatched`/`Delivered` unless `paymentStatus` is `Paid`. Refunds are always a case-by-case admin action, never automatic.
- **The custom-requirement flow skips cart/checkout entirely** rather than reusing the catalogue's add-to-cart pattern — it's a request for the team to price, not a priced order, and forcing it through checkout would misrepresent what's happening (nothing has a price yet).
- **Languages are English and Hindi only, and English text is the translation key.** `t('Place Order')` returns Hindi when a translation exists and English otherwise, so a missing string degrades to English instead of showing a raw key. The Hindi targets standard, neutral app Hindi ("पुष्टि" not "पक्का", "इनवॉइस" not "बिल"), not village-register translation. Admin pages, the invoice and PDF, Circumly and server error messages stay English on purpose. The toggle was removed once (#209) and restored in #312 on this simpler design.
- **Business rules are owner-configurable and off by default.** Seller details, cancellation window, freight, repeat-customer discount, dispatch lead-time text, Terms/Privacy text and account-record retention live in an `AppSetting` table edited in Admin → Business Settings. Each ships with a default that changes nothing, and each is validated server-side. Invoicing refuses to issue until seller details are set rather than printing a wrong tax document.
- **An invoice is an immutable snapshot, numbered without gaps.** Numbers are per financial year and allocated by one atomic upsert, so concurrent orders cannot collide. The PDF renders the stored snapshot, never live order data, so it can never differ from the tax document. A refund issues a credit note scaled so it sums to exactly the refunded amount.
- **Stock is a ledger, and decrements are atomic.** Each product decrement is one statement guarded by `quantity >= n`, so two orders for the last units cannot oversell. Products without a stock row are untracked and behave as before.
- **Accounts are deleted by the support team, and records outlive the account.** Orders and GST invoices are kept for the retention period the owner sets, without the customer's name or contact details; if no period is set, deletion is disabled.
- **Real merge-gating (required CI status checks) isn't enabled** — GitHub only allows this on a public repo or a paid plan; this repo is private free-tier. CI runs and reports on every PR regardless, but doesn't yet block a merge on failure. Documented as a known limitation, not silently absent.
- **The AI assistant proposes; the server decides.** Circumly can only *suggest* profile values. Every value is validated server-side with the same rules as Account Settings, and only whitelisted profile fields can be written, so a model mistake or a prompt-injection attempt cannot touch a role, email or password.
- **Profile writes merge, they never replace.** A client that sends only some address fields cannot drop the rest, and the Account Settings form keeps a customer's unsaved typing when Circumly saves a detail in the background.
- **Themes are tokens, and contrast is enforced at build time.** Every palette is generated from one spec and the generator refuses any palette whose text would fall below WCAG AA (4.5:1), so a new theme cannot ship unreadable.
- **schema.sql is checked against the models in CI.** A fresh database built from it must match what the app expects; drift fails a build instead of surfacing in production.

## Architecture

```
React (Vite) ──▶ Express API ──▶ PostgreSQL (Supabase)
     │                │
     │                ├──▶ Razorpay (test-mode payments)
     │                ├──▶ Supabase Storage (attachments, DB backups)
     │                ├──▶ Ollama Cloud (Circumly assistant, optional)
     │                ├──▶ Web Push (VAPID, optional)
     │                └──▶ SMTP (OTP and order email, dev-console fallback)
     │
     └──▶ Sentry (frontend errors)      Backend also reports to Sentry
```

- **Frontend:** React 19 + Vite 8, Tailwind CSS 4 (CSS-first `@theme` in `src/styles/index.css`, no `tailwind.config.js`), React Router. Installable PWA (manifest and service worker). Deployed to Vercel as a static SPA.
- **Backend:** Node.js + Express, Sequelize ORM, Multer (uploads). Deployed to Render as a free web service.
- **Database:** PostgreSQL, hosted on Supabase (also backs file storage and DB backups).
- **Auth:** JWT, bcrypt-hashed passwords, per-device session tracking with revoke, email-OTP verification (real random codes, hashed, rate-limited), admin login requires a second OTP factor.
- **Testing:** Vitest + Supertest (backend, 470+ tests across 54 files), Playwright (frontend E2E, 21 spec files).
- **CI:** GitHub Actions on every PR — backend suite with coverage thresholds against a real Postgres service container, frontend lint + build + a bundle-size budget (`npm run perf-budget`), and a dependency audit of both packages.
- **Hardening:** `helmet` security headers, an explicit CORS allowlist, a 100 kb JSON body limit, per-IP rate limits (auth, cart, orders, quotations, uploads, Circumly), short-lived signed links for attachments, a `GET /health` endpoint that checks the real database connection, structured logging (`LOG_LEVEL`), and env-var validation at boot.
- **Error monitoring:** Sentry (backend + frontend), opt-in via DSN env vars — safe no-op without one.

## Features

- User accounts with email verification and password recovery
- Product catalogue with categories, search, and filtering
- One combined cart; order type (Order Now vs Schedule for Later) is chosen at checkout, with GST-aware totals and real Razorpay payment (see [Cart & Checkout / Payment Logic](#cart--checkout--payment-logic) below)
- **Custom requirements** — request a product that isn't in the catalogue, with an optional photo/PDF attachment (up to 10MB). This is a lightweight request, not a priced order: it skips cart/checkout entirely and goes straight to the team for review.
- Admin quotation workflow for custom requirements: the team prices a request, the customer accepts or rejects it, and it becomes a payable order once accepted
- A read-only, filterable history of every custom requirement a user has submitted (Profile → My Submitted Requirements), with a date-range filter and Excel export (attachments included as clickable links)
- Popular Products on the homepage — the top products ranked by unique-customer count system-wide, with a dedicated "view all" page combining more popular products and the full catalogue
- Order tracking with real status/payment history, a per-order support thread between customer and team, and email and browser push notifications for order and payment events (gated by each customer's notification preferences)
- **Edit, cancel and reorder:** a customer can edit quantities before paying, cancel within the owner's cancellation window, and reorder a past order in one click
- **GST invoicing:** sequential gap-free invoice numbers per financial year, CGST/SGST vs IGST split by state, HSN codes, a downloadable PDF, and credit notes on refund (see [Invoicing and business settings](#invoicing-and-business-settings))
- **Bulk-quantity price breaks** per product, shown on the product page and applied in the cart
- Wishlist, product compare, product reviews, recently viewed, saved delivery addresses
- Analytics dashboard
- Admin: Product and Category/Subcategory CRUD, bulk product import from CSV/Excel, stock levels with low-stock and out-of-stock views, a quotation queue with aging, a customer directory with per-customer order history, an admin action audit log, user role management, a support inbox for unanswered order threads, bulk order-status updates (My Orders in admin view), Business Settings, per-device session management, email-OTP two-factor login
- **Circumly, an AI onboarding assistant** — collects a new customer's profile through a short chat, so they never need support to finish setup (see [Circumly](#circumly-ai-onboarding-assistant))
- **30 colour themes** with a picker under Account Settings → Appearance (see [Colour themes](#colour-themes))
- **Hindi/English language toggle** in the top bar (see [Languages](#languages))
- Catalogue browsing for guests without signing in
- Role-based access for admin operations

## Cart & Checkout / Payment Logic

The cart is a single combined list — there is no separate "now" cart and "later" cart. Order type is chosen once, at checkout, as exactly one of two options:

| Order Type | Payment Type | Mandatory Payment | Remaining Amount | Dispatch |
|---|---|---|---|---|
| **Order Now** | Full Payment | 100% of order total, paid immediately | None | Immediate |
| **Schedule for Later** | Advance Payment | 20% of order total, paid at scheduling time | 80%, payable any time before the dispatch date | Held until the order is fully paid |

The **dispatch date** picked for a "Schedule for Later" order is the date the seller ships the order — not necessarily the date it's delivered; this distinction is shown to the customer at checkout and on the order's own page. A scheduled order's dispatch date can be moved by the customer up to **2 times** (`PUT /api/orders/:id/reschedule`); the backend re-validates the new date is in the future and rejects a 3rd attempt. If the remaining 80% isn't paid by the dispatch date, the order is **held, not auto-cancelled or auto-charged** — an admin marking an order `Dispatched`/`Delivered` is rejected server-side (`updateOrder`) unless `paymentStatus` is `Paid`. A cancelled order's advance is refunded case-by-case by an admin (`POST /api/orders/:id/refund`), never automatically.

### Razorpay integration

Every priced order pays through Razorpay's test-mode Checkout — create an order → open Razorpay Checkout.js → verify the payment signature server-side (`POST /api/orders/:id/razorpay/create` → Checkout.js → `POST /api/orders/:id/razorpay/verify`, HMAC-SHA256 signature check).

"20% now, 80% later" is implemented with Razorpay's native **Orders API partial payments** (`partial_payment: true` + `first_payment_min_amount` on `orders.create`) — **not** a mandate, e-mandate, UPI Autopay, or any other recurring/auto-debit mechanism. One Razorpay order is created per scheduled order and reused for both installments (`razorpay/create` fetches and reuses the existing Razorpay order while it still has `amount_due > 0`, instead of creating a duplicate); Razorpay itself tracks `amount_paid`/`amount_due` across the two payments. A mandate is unnecessary here because the customer is present and actively completing each payment themselves — mandates exist for charging a customer who isn't present, which doesn't apply to this flow.

**Current limitation, stated plainly:** Razorpay integration is test-mode only (no live keys configured) — the payment flow, signature verification, and partial-payment logic are real and tested, but this is not yet processing real money. Going live only needs real Razorpay keys swapped in; no code change.

## Circumly (AI onboarding assistant)

A floating chat widget on every page except sign-in, checkout and invoice. While a verified customer's profile is incomplete it asks, one question at a time, for their name, company, business type, GSTIN (or none), address, state, city, PIN code and notification preferences, and it can answer short questions about orders and quotations. It runs on Ollama Cloud (`gpt-oss:120b` by default).

- **The server validates everything.** `POST /api/circumly/chat` returns the model's reply plus proposed values; `backend/utils/profileFields.js` checks each one (same GSTIN and PIN rules as Account Settings, state resolved through `country-state-city`) and saves only whitelisted profile fields. If a value is rejected, the model gets one retry so its reply never contradicts what was saved. A transient Ollama error is also retried once.
- **Endpoints** (all require login and are rate limited): `GET /api/circumly/status`, `POST /api/circumly/chat`, `POST` and `PATCH /api/circumly/feedback` (thumbs rating plus an optional comment, stored in the `CircumlyFeedback` table), and `POST /api/circumly/transcript` (emails a copy of the chat, always to the account's own address, never one supplied in the request).
- **Widget:** compact and expanded layouts, drag-to-resize (keyboard accessible, remembered), quick-reply buttons for the current question, emoji picker, optional sound, and a dismissible privacy notice.
- **Configuration:** set `OLLAMA_API_KEY` (optionally `OLLAMA_MODEL`, or `OLLAMA_BASE_URL` to use a local Ollama server). Without a key Circumly hides itself and nothing else changes. Note that a customer's name, company, GSTIN and address are sent to Ollama with each chat turn; the widget says so.

## Invoicing and business settings

Admin → Business Settings edits owner-decided rules stored in the `AppSetting` table (`backend/utils/settings.js` is the single list of keys, validators and defaults):

| Group | What it controls | Default |
|---|---|---|
| Seller details | Legal name, GSTIN, address, state code, invoice prefix printed on invoices | blank; **invoices will not issue until set** |
| Customer cancellation | Hours after placing during which a customer may cancel | blank = customers cannot cancel |
| Freight | Flat charge, with an optional free-above-subtotal threshold | off |
| Repeat-customer discount | Percent off the subtotal after N delivered orders | off |
| Dispatch lead time | A message shown before purchase | blank = hidden |
| Terms of Service / Privacy Policy | Text for the public `/terms` and `/privacy` pages | blank = page and footer link hidden |
| Account deletion | Years to keep order and invoice records after deletion | blank = deletion disabled |

Invoices (`GET /api/orders/:id/invoice`, `.../invoice.pdf`) are issued once per eligible order and never recomputed. Tax is split CGST/SGST for same-state supply and IGST otherwise, using the seller state code and the buyer's state. The PDF uses standard fonts, so amounts print as "Rs." and only English item names appear. A refund (`POST /api/orders/:id/refund`) issues a credit note for exactly the refunded share (`GET /api/orders/:id/credit-note`).

## Languages

English and Hindi. `src/lib/i18nCore.js` holds the pure logic and `src/lib/i18n.jsx` the React provider and `useLang()` hook; Hindi strings are in `src/locales/hi.js`, keyed by the exact English text.

- Use `const { t, tf } = useLang();`. `t('Text {name}', { name })` translates a string with placeholders; `tf(product, 'name')` returns `nameHi` in Hindi mode when the admin filled it in, otherwise `nameEn` (same for `details` and `unit`).
- To translate a new string, wrap it in `t()` and add the Hindi under the same English key in `hi.js`. A missing entry shows English.
- `backend/tests/i18nLocale.p0.test.js` fails on an empty translation or a `{placeholder}` that does not match its English key.
- The choice is saved per browser in `localStorage` (`sne_lang`) and sets `<html lang>`.

## Notifications

Order and payment events send a plain-text email (SMTP) and, when enabled, a browser push notification. Both honour each customer's Account Settings toggles (`orderUpdates`, `paymentAlerts`). `smsAlerts` is stored but inert, since there is no SMS channel yet.

- **Email:** set the `SMTP_*` variables. Without them the OTP falls back to the dev console and order emails are skipped.
- **Web Push:** generate keys once with `npx web-push generate-vapid-keys`, then set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a `mailto:` address) on the backend. Without them push is disabled and nothing else changes.
- **WhatsApp and SMS are on hold** (paid providers); see the roadmap.

## Colour themes

30 themes in two groups, Professional and Vivid, chosen under Account Settings → Appearance. The choice applies instantly and is remembered per browser; an inline script in `index.html` applies it before first paint so there is no flash. The default is Sage Studio.

- `src/lib/themes.js` is the single source of truth; `npm run themes` (`scripts/generate-themes.mjs`) regenerates `src/styles/themes.css`. Commit both after editing a palette.
- Colours are RGB channel CSS variables that Tailwind reads (`bg-primary`, `bg-cta`, `to-primary-glow`, and themed `slate-*`/`gray-*` ramps), so opacity modifiers keep working. Status colours (success, warning, danger) are deliberately not themed.
- The generator refuses to build a palette where white text on the primary, the primary on the background, CTA text on the CTA, or white text on the gradient end falls below 4.5:1.
- To add a theme: add a `palette({...})` entry in `themes.js`, run `npm run themes`, and check it in the picker.

## Database schema and migrations

`backend/schema.sql` bootstraps a fresh database, while the app itself runs on the Sequelize models. Production runs `sequelize.sync({ alter: false })`, which creates missing *tables* but never alters existing ones, so a new *column* needs its script from `backend/scripts/*.sql`. Scripts are idempotent and applied in filename order by a small runner that records what it has run:

```bash
cd backend   # DATABASE_URL or DB_* must point at the target database
npm run migrate status              # applied vs pending scripts (default)
npm run migrate apply --yes         # run pending scripts in order
npm run migrate baseline --yes      # once, on a database where scripts were already run by hand
```

Each command prints the target database first, and `apply` and `baseline` do nothing without `--yes`. Raw-SQL scripts should be smoke-tested against a real Postgres before release, because the test database is built from the models and can hide type bugs (for example `TIMESTAMP` vs `TIMESTAMPTZ`).

- A CI test (`backend/tests/schemaSync.p0.test.js`) fails if any model and `schema.sql` disagree on columns, or if the database would be looser than the model about `NOT NULL`.
- `node backend/scripts/print-schema-check-sql.js` prints a read-only SQL query, generated from the models, that lists any table or column a live database is missing. An empty result means the database matches the app.

## Project structure

```
backend/    Express API (routes, controllers, models, middleware)
  scripts/  SQL migrations and the migrate runner, DB backup and retention, schema check, demo seeding
  utils/    Settings, invoicing PDF, stock ledger, price tiers, push, email, audit log
  uploads/  Uploaded custom-requirement attachments (gitignored)
  tests/    Vitest + Supertest API tests
src/        React frontend (pages, components, contexts)
  lib/      API client, validation, i18n, themes.js (colour palettes)
  locales/  hi.js (Hindi strings, keyed by English text)
  styles/   index.css (Tailwind 4 theme) and generated themes.css
scripts/    generate-themes.mjs (palette spec -> themes.css), check-bundle-budget.mjs, generate-pwa-icons.mjs
tests/      Playwright end-to-end tests
.github/workflows/  CI (every PR) and scheduled DB backup
```

## Getting started

Requires Node.js and a local PostgreSQL instance.

```bash
# Backend
cd backend
npm install
npm run dev

# Frontend (from project root)
npm install
npm run dev
```

See `backend/.env.example` for required environment variables (Circumly, SMTP, Razorpay and Web Push are all optional locally; the `VAPID_*` keys are described under [Notifications](#notifications)) and `backend/config/database.js` for database connection setup. After editing a colour palette, run `npm run themes` from the project root. Other root scripts: `npm run lint` (oxlint), `npm run build`, `npm run perf-budget`.

## Error monitoring

Both backend and frontend report runtime errors to Sentry, but only if a DSN
is configured — unset, they no-op entirely (safe for local dev). One-time
setup:

1. At sentry.io (free tier), create a Node project (backend) and a React
   project (frontend), or one project covering both.
2. Backend: set `SENTRY_DSN` (see `backend/.env.example`) — on Render, add it
   as an env var (`render.yaml` lists it as `sync: false`, so it must be set
   manually in the dashboard, same as `JWT_SECRET`/`DATABASE_URL`).
3. Frontend: set `VITE_SENTRY_DSN` in Vercel's project environment variables
   (Vite only exposes `VITE_`-prefixed vars to the client bundle).

## Testing

```bash
# Frontend end-to-end (Playwright)
npx playwright test

# Backend API (Vitest + Supertest)
cd backend
npm test
```

470+ backend tests across 54 files, plus the Playwright E2E suite (21 spec files, which can lag behind the UI and are not run by CI). CI (`.github/workflows/ci.yml`) runs the backend suite with coverage thresholds (against a real Postgres service container), frontend lint, build and bundle budget, and a dependency audit on every pull request — not currently required to merge (see [Known limitations](#known-limitations)).

The end-to-end tests need the backend, frontend and database to be running.

## Database backups

`.github/workflows/backup.yml` runs `backend/scripts/backup-database.js` daily
at 20:00 UTC (and on-demand via the Actions tab's "Run workflow" button),
dumping the database with `pg_dump` and uploading it to a private Supabase
Storage bucket. After each upload it prunes old dumps, keeping the newest 30
(`BACKUP_KEEP`, adjustable when run manually). One-time setup:

1. In the Supabase dashboard, create a **private** Storage bucket named
   `database-backups` (Storage → New bucket — leave "Public bucket" off,
   unlike the attachments bucket).
2. In the repo's Settings → Secrets and variables → Actions, add:
   - `PROD_DATABASE_URL` — the production Supabase Postgres connection
     string (same value as Render's `DATABASE_URL`)
   - `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` — same values as Render's

Restore a dump:

```bash
pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" the-file.dump
```

Only files this script created are ever pruned. Nothing alerts anyone if a
nightly run fails; check the Actions tab.

## Deployment

Free-tier stack — no paid plan on any service:

- **Frontend:** [Vercel](https://vercel.com) — static hosting for the Vite build. `vercel.json` handles the SPA rewrite (React Router routes all resolve to `index.html`).
- **Backend:** [Render](https://render.com) free web service — `render.yaml` defines it (Render → New → Blueprint, point at this repo).
- **Database:** [Supabase](https://supabase.com) free Postgres project.
- **File uploads:** Supabase Storage (same project) — production has no persistent disk on Render's free tier, so requirement attachments upload to a Supabase Storage bucket instead of local disk (dev/test still use local disk, unchanged).

### One-time setup

1. **Supabase** — create a project. Then:
   - Project Settings → Database → Connection string (URI) → this is `DATABASE_URL`.
   - Project Settings → API → Project URL is `SUPABASE_URL`, `service_role` secret key is `SUPABASE_SERVICE_ROLE_KEY`.
   - Storage → New bucket → name it `requirement-attachments`. It can be public (attachments are gated by their unguessable UUID filename) or private: the app opens attachments through short-lived signed links (`GET /api/uploads/signed-url`), so both work. Product photos use the same bucket, so check where they are served from before making it private.
2. **Render** — New → Blueprint → this repo (uses `render.yaml`). Fill in the `sync: false` env vars (`JWT_SECRET`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) in the dashboard. Also set the Razorpay keys, the SMTP variables (OTP, order and transcript email), for Circumly `OLLAMA_API_KEY`, and for browser push the `VAPID_*` keys; all but `VAPID_*` are listed in `backend/.env.example`. After deploying a release that adds a SQL script, run `npm run migrate status` then `npm run migrate apply --yes` against production. Use Supabase's IPv4 pooler connection string for `DATABASE_URL` — Render cannot reach the direct IPv6-only host. Note the deployed URL (`https://sne-platform-api.onrender.com` or similar).
3. **Vercel** — New Project → this repo. Set env var `VITE_API_URL` to `https://<your-render-url>/api`. Deploy.

Free-tier tradeoff: Render's free web service spins down after ~15 min idle, so the first request after a gap takes ~30-50s to wake up.

## Known limitations

Stated plainly, not hidden:

- **No merge-gating.** CI reports pass/fail on every PR but can't block a merge — GitHub requires a public repo or paid plan for required status checks, and this repo is private free-tier.
- **Razorpay is test-mode only.** Real payment flow and signature verification, no live keys configured.
- **Order status is changed in bulk only.** Admins select orders in My Orders and apply a status; there is no single-order status screen. The backend rejects dispatching an unpaid order either way.
- **Only English and Hindi**, and the Hindi is AI-drafted and needs a native speaker's review. Existing `nameHi` product data may be English copies, since nothing displayed it between #209 and #312.
- **Server error messages are English** even in Hindi mode.
- **WhatsApp and SMS are not built**; `smsAlerts` is stored but inert.
- **No multi-vendor support.** It was scoped out and the issues closed as not planned.
- **Accounts are deleted by the support team**, not self-serve, because a customer's orders and GST invoices must be retained. The Delete Account screen explains this and links to Help, and deletion stays disabled until the owner sets a retention period.
- **Circumly depends on Ollama Cloud, and email on Gmail SMTP.** Ollama errors are retried once; SMTP failures are not, so a transcript email can occasionally need a second try.
- **Rate limits are per IP**, not per account.
- **Theme choice is per browser**, not saved to the customer's account.
- **Backup failures are silent** — nothing alerts anyone if a nightly run fails.

## Roadmap

Tracked as GitHub Issues, labelled by category. Most of the original audit backlog (invoicing and tax, stock, price breaks, wishlist and reviews, bulk import, audit log, customer directory, order edit and cancel, support threads, web push, Hindi) has shipped. What remains:

- **WhatsApp and SMS notifications** (#144–151, #153, #167): order, payment, dispatch and quotation messages, opt-in capture and an SMS fallback. On hold because they need a paid provider.
- **Reliability:** an alert when a nightly backup fails, per-account rate limits
- **Growth/UX:** cart and order actions through Circumly, theme preference saved to the account, more languages if demand appears
- **Admin tooling:** a single-order status screen

Multi-vendor support was considered and deliberately dropped.

## Contributing / workflow

Every change ships via a GitHub Issue (problem statement) → feature branch → PR (linked to the issue, with a test plan) → review → merge — not direct commits to `main`. This is enforced by habit, not tooling (see [Known limitations](#known-limitations) on merge-gating).
