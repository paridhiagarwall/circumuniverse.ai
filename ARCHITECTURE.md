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
