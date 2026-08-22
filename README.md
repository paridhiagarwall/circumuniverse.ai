# SNE B2B Platform

A B2B sourcing and ordering platform for auto parts and automotive lubricants — product catalogue, requirement cart, custom quote requests, checkout, and order tracking.

## Tech stack

- **Frontend:** React + Vite, Tailwind CSS
- **Backend:** Node.js + Express, Sequelize ORM
- **Database:** PostgreSQL
- **Testing:** Playwright

## Features

- User accounts with email verification and password recovery
- Product catalogue with categories, search, and filtering
- Requirement cart supporting immediate and scheduled orders
- Custom/quote-required items with an admin pricing workflow
- GST-aware checkout with multiple payment options
- Order tracking with real status/payment history
- Analytics dashboard
- Role-based access for admin operations

## Project structure

```
backend/    Express API (routes, controllers, models, middleware)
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
npx playwright test
```

Requires the backend, frontend, and database to be running.
