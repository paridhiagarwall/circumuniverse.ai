# Product Requirements Document — CircumUniverse (SNE Platform)

**Status:** Live product. Describes current functional requirements and user flows, not a future spec.

## 1. Problem

Small and mid-size sellers take bulk orders over phone or WhatsApp: no catalogue to browse, no price transparency, no order history, and no structured record of GST status, payment state, or dispatch timing.

## 2. Goal

Give sellers of any physical product or service a self-serve B2B bulk-ordering platform: a catalogue, GST-aware checkout, and a quotation flow for anything outside the catalogue.

## 3. Non-goals

- Not a mandate-based payment system — the scheduled-order split uses Razorpay Orders API partial payments, and the customer pays each installment themselves.
- Not an auto-refund or auto-cancellation system — overdue scheduled orders are held for manual admin action, never auto-charged or auto-cancelled.
- Not automatic quotation pricing — every custom requirement is priced by an admin, never auto-priced.
- Required CI status checks are out of scope for now — blocked by GitHub plan tier, not by implementation choice.

## 4. User stories

- As a **customer**, I browse/search the catalogue without signing in, and sign in to order.
- As a **customer**, I choose Order Now or Schedule for Later (20% now / 80% by a due date) at checkout.
- As a **customer**, I request something not in the catalogue with an optional photo/PDF, and accept or reject the team's quote.
- As a **customer**, I track exactly what I've paid vs. what I owe, per order.
- As a **customer**, I onboard through Circumly, a chat assistant, instead of filling a long form.
- As a **customer**, I pick from 30 colour themes and switch between English and Hindi.
- As an **admin**, I log in with a second email-OTP factor, separate from the customer login.
- As an **admin**, I manage the catalogue, price quotations, update order status, and see every customer's order history.
- As an **admin**, I configure business rules (GST, freight, cancellation, discounts, legal text) from Business Settings — nothing changes until I set it.

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-1 | GST added at checkout only, never deducted |
| FR-2 | Scheduled-order split (20%/80%) via Razorpay Orders API partial payments, not a mandate |
| FR-3 | Order cannot move to `Dispatched`/`Delivered` unless `paymentStatus` is `Paid` — enforced server-side |
| FR-4 | Overdue scheduled order is held, never auto-cancelled or auto-charged |
| FR-5 | Custom-requirement flow skips cart/checkout — unpriced until admin quotes it |
| FR-6 | Missing Hindi translation falls back to English, never shows a raw key |
| FR-7 | Invoice numbers are sequential, gap-free, per financial year, allocated by one atomic upsert |
| FR-8 | Invoice PDF renders the stored snapshot only — never live order data |
| FR-9 | Stock decrement is one atomic statement guarded by `quantity >= n` |
| FR-10 | Circumly may only suggest whitelisted profile fields; server validates every value with the same rules as a manual edit |
| FR-11 | Profile writes from Circumly merge, never replace, existing data |
| FR-12 | Every colour theme must pass WCAG AA (4.5:1) contrast at generation time |
| FR-13 | `schema.sql` checked against ORM models in CI — drift fails the build |

## 4. Non-functional requirements

- 470+ backend tests (Vitest + Supertest) against a real Postgres service container; 21 Playwright E2E specs.
- Rate limits per route group (auth, cart, orders, quotations, uploads, Circumly).
- Structured logging, env-var validation at boot, `GET /health` checks real DB connection.

## 5. Release scope — current

In: catalogue, cart/checkout, custom requirements + quotations, GST invoicing + credit notes, order tracking, Circumly onboarding, 30 themes, English/Hindi, admin suite.

Out: required CI status checks (GitHub plan limitation, not a choice), automatic refunds.

## 6. Success metrics

- Zero oversell incidents (stock ledger).
- Zero invoice/PDF mismatch incidents.
- Zero scheduled orders dispatched unpaid.
- Zero unauthorized profile-field writes via Circumly.

## 7. Open items

- Required CI status checks — blocked on repo plan tier, not implementation.

---
*Generated from the current codebase and README on 2026-12-07.*
