# SNE B2B Platform

A B2B sourcing and ordering platform for auto parts and automotive lubricants, built for rural and semi-urban India — product catalogue, cart-based checkout, and a separate lightweight flow for requesting products not in the catalogue.

## Tech stack

- **Frontend:** React + Vite, Tailwind CSS
- **Backend:** Node.js + Express, Sequelize ORM, Multer (file uploads)
- **Database:** PostgreSQL
- **Testing:** Playwright (frontend E2E), Vitest + Supertest (backend API)

## Features

- User accounts with email verification and password recovery
- Product catalogue with categories, search, and filtering
- One combined cart; order type (Order Now vs Schedule for Later) is chosen at checkout, with GST-aware totals and real Razorpay payment (see [Cart & Checkout / Payment Logic](#cart--checkout--payment-logic) below)
- **Custom requirements** — request a product that isn't in the catalogue, with an optional photo/PDF attachment (up to 10MB). This is a lightweight request, not a priced order: it skips cart/checkout entirely and goes straight to the team for review.
- Admin quotation workflow for custom requirements: the team prices a request, the customer accepts or rejects it, and it becomes a payable order once accepted
- A read-only, filterable history of every custom requirement a user has submitted (Profile → My Submitted Requirements), with a date-range filter and Excel export (attachments included as clickable links)
- Popular Products on the homepage — the top products ranked by unique-customer count system-wide, with a dedicated "view all" page combining more popular products and the full catalogue
- Order tracking with real status/payment history
- Analytics dashboard
- Role-based access for admin operations

## Cart & Checkout / Payment Logic

The cart is a single combined list — there is no separate "now" cart and "later" cart. Order type is chosen once, at checkout, as exactly one of two options:

| Order Type | Payment Type | Mandatory Payment | Remaining Amount | Dispatch |
|---|---|---|---|---|
| **Order Now** | Full Payment | 100% of order total, paid immediately | None | Immediate |
| **Schedule for Later** | Advance Payment | 20% of order total, paid at scheduling time | 80%, payable any time before the dispatch date | Held until the order is fully paid |

The **dispatch date** picked for a "Schedule for Later" order is the date SNE ships the order — not necessarily the date it's delivered; this distinction is shown to the customer at checkout and on the order's own page. A scheduled order's dispatch date can be moved by the customer up to **2 times** (`PUT /api/orders/:id/reschedule`); the backend re-validates the new date is in the future and rejects a 3rd attempt. If the remaining 80% isn't paid by the dispatch date, the order is **held, not auto-cancelled or auto-charged** — an admin marking an order `Dispatched`/`Delivered` is rejected server-side (`updateOrder`) unless `paymentStatus` is `Paid`. A cancelled order's advance is refunded case-by-case by an admin (`POST /api/orders/:id/refund`), never automatically.

### Razorpay integration

Every priced order pays through Razorpay's test-mode Checkout — create an order → open Razorpay Checkout.js → verify the payment signature server-side (`POST /api/orders/:id/razorpay/create` → Checkout.js → `POST /api/orders/:id/razorpay/verify`, HMAC-SHA256 signature check).

"20% now, 80% later" is implemented with Razorpay's native **Orders API partial payments** (`partial_payment: true` + `first_payment_min_amount` on `orders.create`) — **not** a mandate, e-mandate, UPI Autopay, or any other recurring/auto-debit mechanism. One Razorpay order is created per scheduled SNE order and reused for both installments (`razorpay/create` fetches and reuses the existing Razorpay order while it still has `amount_due > 0`, instead of creating a duplicate); Razorpay itself tracks `amount_paid`/`amount_due` across the two payments. A mandate is unnecessary here because the customer is present and actively completing each payment themselves — mandates exist for charging a customer who isn't present, which doesn't apply to this flow.

## Project structure

```
backend/    Express API (routes, controllers, models, middleware)
  uploads/  Uploaded custom-requirement attachments (gitignored)
  tests/    Vitest + Supertest API tests
src/        React frontend (pages, components, contexts)
tests/      Playwright end-to-end tests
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

See `backend/.env.example` for required environment variables and `backend/config/database.js` for database connection setup.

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

## Database backups

`.github/workflows/backup.yml` runs `backend/scripts/backup-database.js` daily
(and on-demand via the Actions tab's "Run workflow" button), dumping the
database with `pg_dump` and uploading it to a private Supabase Storage
bucket. One-time setup:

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

Not yet handled: pruning old backups (the bucket grows unbounded) — a
follow-up item, not a blocker for having backups exist at all.

Both require the backend, frontend, and database to be running.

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
   - Storage → New bucket → name it `requirement-attachments`, make it **public** (attachments are already gated only by their unguessable UUID filename, same as the local-disk behavior).
2. **Render** — New → Blueprint → this repo (uses `render.yaml`). Fill in the `sync: false` env vars (`JWT_SECRET`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) in the dashboard. Note the deployed URL (`https://sne-platform-api.onrender.com` or similar).
3. **Vercel** — New Project → this repo. Set env var `VITE_API_URL` to `https://<your-render-url>/api`. Deploy.

Free-tier tradeoff: Render's free web service spins down after ~15 min idle, so the first request after a gap takes ~30-50s to wake up.
