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
- Cart supporting immediate and scheduled orders, GST-aware checkout with multiple payment options
- **Custom requirements** — request a product that isn't in the catalogue, with an optional photo/PDF attachment (up to 10MB). This is a lightweight request, not a priced order: it skips cart/checkout entirely and goes straight to the team for review.
- Admin quotation workflow for custom requirements: the team prices a request, the customer accepts or rejects it, and it becomes a payable order once accepted
- A read-only, filterable history of every custom requirement a user has submitted (Profile → My Submitted Requirements), with a date-range filter and Excel export (attachments included as clickable links)
- Popular Products on the homepage — the top products ranked by unique-customer count system-wide, with a dedicated "view all" page combining more popular products and the full catalogue
- Order tracking with real status/payment history
- Analytics dashboard
- Role-based access for admin operations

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

## Testing

```bash
# Frontend end-to-end (Playwright)
npx playwright test

# Backend API (Vitest + Supertest)
cd backend
npm test
```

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
