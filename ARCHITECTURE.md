# Architecture — CircumUniverse (SNE Platform)

```mermaid
flowchart TB
    Customer["Customer browser<br/>React 19 + Vite 8, Tailwind v4<br/>PWA (manifest + service worker)"]
    AdminUI["Admin browser<br/>same SPA, admin routes<br/>email-OTP 2FA"]

    Vercel["Vercel<br/>static SPA hosting"]
    Customer --> Vercel
    AdminUI --> Vercel

    Vercel -->|HTTPS| API["Express API<br/>Render (free web service)"]

    subgraph APIInternals["API internals"]
        Auth["JWT auth, bcrypt, per-device sessions<br/>email-OTP (customer + admin 2nd factor)"]
        Orders["Orders / cart / checkout<br/>GST calc, stock ledger (atomic)"]
        Invoicing["Invoicing<br/>gap-free numbering per FY,<br/>immutable snapshot → PDF"]
        Circumly["Circumly<br/>AI onboarding assistant<br/>server validates/whitelists every write"]
        RateLimit["Per-IP rate limits<br/>(auth, cart, orders, quotations, uploads, Circumly)"]
    end

    API --> APIInternals

    DB[("PostgreSQL<br/>Supabase<br/>Sequelize ORM")]
    Orders <--> DB
    Invoicing <--> DB
    Auth <--> DB

    Razorpay["Razorpay<br/>Order Now: full payment<br/>Schedule: 20%/80% partial payments (Orders API)"]
    Orders <-->|test mode| Razorpay

    Storage["Supabase Storage<br/>custom-requirement attachments, DB backups"]
    API <--> Storage

    OllamaCloud["Ollama Cloud<br/>(optional — Circumly LLM calls)"]
    Circumly -.optional.-> OllamaCloud

    WebPush["Web Push (VAPID)<br/>(optional)"]
    SMTP["SMTP<br/>OTP + order email<br/>(dev-console fallback)"]
    API --> WebPush
    API --> SMTP

    Sentry["Sentry<br/>error monitoring"]
    Customer -.frontend errors.-> Sentry
    API -.backend errors.-> Sentry

    CI["GitHub Actions CI<br/>Vitest+Supertest (470+ tests, real Postgres container)<br/>Playwright E2E (21 specs)<br/>schema.sql vs. ORM model drift check"]
    API -.runs on every PR.-> CI
```

## Notes

- **Nothing auto-charges or auto-cancels.** The 20%/80% split uses Razorpay's partial-payment API because the customer is present and pays each part themselves — not a mandate. A missed due date holds the order; an admin decides, server-side, whether `Dispatched`/`Delivered` can ever apply (blocked unless `paymentStatus` is `Paid`).
- **Invoicing is one-way:** the PDF always renders the stored snapshot, never a live query — so the tax document and the database can never silently diverge.
- **Circumly cannot write anything on its own authority.** It proposes profile values; the API validates each one with the same rules as a manual Account Settings edit, and only whitelisted fields are writable — a model mistake or prompt injection cannot touch role, email, or password.
- **Required CI status checks are not enabled** — a private free-tier GitHub repo cannot gate merges on CI the way a public or paid-plan repo can. CI still runs and reports on every PR; it just doesn't block merge yet. Documented limitation, not an oversight.

---
*Generated from the current codebase and README on 2026-12-07.*
