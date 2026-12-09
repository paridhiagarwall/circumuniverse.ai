# Business Requirements Document — CircumUniverse (SNE Platform)

**Status:** Live product. Describes requirements as implemented, for reference and onboarding — not a future spec.

## 1. Business objective

CircumUniverse replaces ad hoc phone/WhatsApp bulk ordering with a structured, self-serve B2B platform: a catalogue, GST-aware checkout, and a quotation flow for anything outside the catalogue. The objective is a working order pipeline for sellers of any physical product or service, without them building one from scratch.

## 2. Current state (the problem)

Small and mid-size sellers take bulk orders over phone or WhatsApp today: no catalogue to browse, no price transparency, no order history, and no structured record of GST status, payment state, or dispatch timing. CircumUniverse replaces that with a self-serve flow, while a dedicated custom-requirement flow still covers anything outside the fixed catalogue.

## 3. Stakeholders

- **Customer** — a business buying in bulk, usually GST-registered for resale. Needs: browse/search the catalogue, order now or reserve stock with a smaller upfront payment, track paid vs. due, request something not in the catalogue.
- **Admin** (internal team) — manages the catalogue, prices custom requirements as quotations, updates order status through fulfillment, sees every customer's orders. Logs in behind email-OTP two-factor auth, separate from customer login.

## 4. Scope

**In:**
- Product catalogue with categories, search, filtering; guest browsing without signing in.
- One combined cart; order type (Order Now vs. Schedule for Later) chosen at checkout, with GST-aware totals and real Razorpay payment.
- Custom-requirement flow for anything not in the catalogue, with optional photo/PDF attachment, admin quotation, and accept/reject by the customer.
- GST invoicing: sequential gap-free invoice numbers per financial year, CGST/SGST vs. IGST split by state, HSN codes, downloadable PDF, credit notes on refund.
- Order tracking with status/payment history, support thread per order, email and push notifications.
- Edit, cancel (within owner-set window), and one-click reorder.
- Bulk-quantity price breaks, wishlist, compare, reviews, recently viewed, saved addresses.
- Admin: product/category CRUD, bulk import, stock levels, quotation queue, customer directory, audit log, role management, support inbox, Business Settings.
- Circumly — in-app AI onboarding assistant that collects a new customer's profile through chat.
- 30 colour themes and English/Hindi language toggle.

**Out:**
- Required CI status checks — not available on a private free-tier GitHub repo; CI runs and reports but doesn't yet block merge on failure.
- Automatic refunds or auto-cancellation of overdue scheduled orders.

## 5. Cost-benefit

Building this in-house trades engineering time for removing the recurring cost of unstructured phone/WhatsApp ordering: lost orders, pricing disputes, no audit trail, manual GST bookkeeping. The platform is live and already carrying real orders and real Razorpay payments — the build cost is sunk, and the ongoing cost is maintenance, not development from zero.

## 6. Risks

- **No CI merge-gating:** a broken build can still land on `main` because required status checks aren't available on the current GitHub plan. Mitigation: CI still runs and reports failures, it just doesn't block them.
- **No automatic refunds or auto-cancellation:** an overdue scheduled order sits held, never auto-charged or auto-cancelled. This is a deliberate choice (see binding decisions below), not an oversight — but it means stale orders need manual admin follow-up.
- **Circumly writing to customer profiles:** mitigated by server-side validation against the same rules as a manual edit, and a merge-only (never replace) write policy — a prompt-injection attempt cannot touch role, email, or password.

## 7. Binding product decisions (constraints, not preferences)

- GST is added at checkout, never deducted — the buyer reclaims it later via their own Input Tax Credit.
- The 20%/80% scheduled-order split uses Razorpay Orders API partial payments, not a mandate — the customer is present and pays each installment themselves.
- A scheduled order missing its 80%-due date is held, never auto-cancelled or auto-charged; enforced server-side (an order cannot move to `Dispatched`/`Delivered` unless `paymentStatus` is `Paid`). Refunds are always a manual admin action.
- The custom-requirement flow skips cart/checkout entirely — it is an unpriced request for the team to quote, not an order.
- English is the translation key; a missing Hindi string degrades to English, never a raw key. Admin pages, invoices, Circumly, and server errors stay English on purpose.
- Business rules (GST invoicing, freight, cancellation, discounts, legal text) are owner-configurable via Admin → Business Settings, off/default until explicitly set. Invoicing refuses to issue until seller details are set.
- An invoice is an immutable snapshot, numbered without gaps per financial year via one atomic upsert; the PDF renders the stored snapshot, never live order data.
- Stock is a ledger; each decrement is one atomic statement guarded by `quantity >= n` to prevent overselling.
- Accounts are deleted by support; orders/invoices are retained per owner-set retention period, with customer PII stripped.
- Circumly can only suggest profile values; the server validates every value against Account Settings rules and only writes whitelisted fields — a prompt-injection attempt cannot touch role, email, or password. Profile writes merge, never replace.
- Every colour theme is generated from one spec; the generator refuses any palette failing WCAG AA (4.5:1) contrast.
- `schema.sql` is checked against the ORM models in CI — drift fails the build, not production.

## 6. Out of scope (explicit)

- No real merge-gating (required CI status checks) — not available on a private free-tier GitHub repo; CI runs and reports but does not yet block merge on failure. Documented limitation.
- No automatic refunds or auto-cancellation of overdue scheduled orders.

## 7. Architecture

React (Vite) frontend → Express API → PostgreSQL (Supabase), with Razorpay (payments), Supabase Storage (attachments/backups), Ollama Cloud (Circumly, optional), Web Push (optional), SMTP (OTP/order email). Sentry on both frontend and backend. Deployed: frontend on Vercel, backend on Render.

## 8. Success criteria

- No two orders can oversell the last units of stock (atomic ledger).
- No invoice PDF can ever diverge from its stored snapshot.
- No scheduled order reaches `Dispatched`/`Delivered` while unpaid.
- No AI-suggested profile value reaches the database without server-side validation against the same rules as a manual edit.

## 9. Known gaps (tracked, not hidden)

- Required CI status checks disabled by repo plan tier, not by choice.

---
*Generated from the current codebase and README on 2026-12-07. Source of truth for any conflict: the code itself.*
