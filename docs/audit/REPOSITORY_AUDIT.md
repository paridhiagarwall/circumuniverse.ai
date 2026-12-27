# Phase 0 repository assessment

**Keep the working B2B order flow and extend it incrementally.** The React client, Express API and PostgreSQL schema already support multiple sellers. The first release decision depends on proving tenant isolation and migration parity, not selecting a new framework.

## Snapshot and scope

Local review of `rebuild/growth` at `8144f48`, tracking `origin/main`. Initial short status showed no changes. Recent history covers the proprietary license (#376) and PRD/BRD restructure (#375). No tracked AGENTS.md at inspection. Use `.agents/rules/ui_ux.md` for bilingual UI conventions. No remote state, deployed version or database contents were checked.

[BRD](../../BRD.md) and [PRD](../../PRD.md) describe existing bulk ordering, GST checkout and custom quotation workflows. Compare [architecture](../../ARCHITECTURE.md) and [traceability](../REQUIREMENT_TRACEABILITY.md) against implementation before treating a historical gap as open. The [implementation report](../FINAL_IMPLEMENTATION_REPORT.md) describes another branch.

## System map

| Boundary | Evidence and behavior | Preserve |
|---|---|---|
| Client | `src/App.jsx`, pages, AuthContext and CartContext, ProtectedRoute and AdminRoute, shared UI and locales. React 19, Router 7, Vite 8, Tailwind 4. | English/Hindi flows, storefront branding and order support. Keep enforcement on the server. |
| API | `backend/app.js` mounts /api/auth, workspaces, products, categories, cart, wishlist, addresses, orders, uploads, push, circumly, ai, admin and platform under /api. Routes delegate to controllers. | Keep account, workspace and platform permissions distinct. Preserve raw Razorpay webhook processing before JSON parsing. |
| Data | Sequelize 6 with pg. TenantMembership links User and Tenant. TenantRole, ProductStock, CustomerPrice, OrderItem, Quotation, InvoiceCounter, Payment and Subscription cover separate business concerns. | Keep tenant scoping, per-tenant uniqueness and invoice continuity. Compare models, schema.sql and applied SQL before changes. |
| Operations | Separate npm manifests and lockfiles at root and backend. Compose defines PostgreSQL 15. Vercel rewrites API requests to Render and other paths to the SPA. Render starts the Node API. GitHub workflows define CI and backups. | Keep lockfiles, bundle budget and backup automation. Configuration alone cannot establish successful deployment or recovery. |

## Verification evidence

At inspection, 79 tracked backend test files (Vitest/Supertest) and 22 Playwright specs covered areas including sessions, custom roles, tenant boundaries, payment handling, checkout, attachments and responsive layouts. Counts describe files only. The historical report records 896 tests across 78 files and earlier intermittent failures including webPush. Those figures cannot establish this branch's baseline.

[PROJECT_STATUS.md](../../PROJECT_STATUS.md) is the owner's record for build, lint, type-check and test results, including pre-existing failures. No checks were executed for this review. CI defines backend coverage, frontend lint/build, bundle budget and production dependency audits. No dedicated root type-check script or Playwright step was evident in ci.yml.

## Implementation sequence and completion

1. Reconcile the owner's baseline with [security checks](SECURITY_BASELINE.md) and [debt priorities](TECHNICAL_DEBT_REGISTER.md). Use isolated fixtures for two sellers and one customer with multiple memberships.
2. Trace one existing catalogue → cart → order → invoice journey. Record price, GST, ownership and stock expectations before refactoring. Add regression cases first.
3. Deliver changes by small vertical slice. Review migrations and recovery separately before any rollout.

A slice is done when acceptance cases link to tests, permitted and denied actions are covered, existing bilingual flows still work, schema changes have rehearsal and recovery evidence, and baseline differences are explained. Record unresolved risks and verification results with the owner. This assessment provides no deployment clearance.
