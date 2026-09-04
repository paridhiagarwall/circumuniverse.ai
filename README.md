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
