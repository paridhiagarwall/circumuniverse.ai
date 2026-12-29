# CircumUniverse Growth

Local pilot on rebuild/growth, based on 8144f48. Release review remains open. Nothing deployed or sent externally.

## Milestones and evidence

1. [Audit](docs/audit/REPOSITORY_AUDIT.md) and [skill inventory](docs/audit/SKILL_INVENTORY.md). Legacy build passed. Lint warnings and missing type-check. Two OTP failures out of 917 before repair.
2. [Market research](docs/research/MARKET_RESEARCH.md), [competitors](docs/research/COMPETITOR_ANALYSIS.md) and [strategy](docs/strategy/PRODUCT_STRATEGY.md) support a test with Pune corrugated packaging suppliers. Private demand, renewal and price remain hypotheses. [Source register](docs/research/SOURCES.md).
3. [BRD](docs/product/BRD.md), [PRDs](docs/product/MASTER_PRD.md), [backlog](docs/product/USER_STORIES.md), [roadmap](docs/product/PRODUCT_ROADMAP.md), [architecture](docs/architecture/SYSTEM_ARCHITECTURE.md) and [design](docs/design/DESIGN_SYSTEM.md) describe targets. The following implementation record governs actual availability.
4. React/Vite growth/ plus Express and PostgreSQL backend/growth/. Synthetic registration, review, storefront, catalog, search, inquiry and qualification, shared RFQs, private quotes, single acceptance and PO. Sandbox entitlement and manual campaign workflows. Role-scoped counts and events. Legacy OTP check repaired in backend/utils/otp.js. Dependency locks refreshed in isolated copy. Deployment artifacts under growth/ and .github/workflows/growth.yml.
5. [Execution evidence](docs/qa/RESULTS.md) includes deviations, performance and security findings. Both builds passed, clean legacy 917/917 passed with synthetic settings. Growth scenario and browser run passed. Fresh demo boot, synthetic history and vendor campaign reporting confirmed. See [demo](docs/deployment/DEMO.md).
6. Key commands from root include npm run build, npm run lint, backend npm test with isolated variables, npm audit --omit=dev in both packages, bash growth/local.sh, node --test backend/growth/flow.js, node growth/journey.mjs and node backend/growth/benchmark.js. Use README for prerequisites. Docker, CI, production and external services unverified.

## Readiness milestone · 27 December 2026

Latest local checks supersede earlier pilot notes. [Readiness evidence](docs/qa/READINESS.md) covers the revised bootstrap, policies, identity, staff access, billing, tests, dependency changes and known gaps. The running development instance uses a new private database. No push or external deployment.

## Resume

Read [decisions](DECISION_LOG.md), [gates](BLOCKERS.md) and [tasks](TASKS.md). Next execute isolated container CI on an equipped runner and validate independent service integrations in staging after authorization. Local synthetic demo only. No production authorization.

## Hosted validation and integration

PR #378 adds native and container CI, local TLS support and offline Razorpay fixtures. The initial native jobs passed. Both Trivy jobs failed to resolve the old action tag. The replacement uses the published v0.36.0 commit. Check GitHub for current run status. Synthetic charge, failure and mismatch tests passed locally. No provider credentials used. Production remains on hold. Vercel Git deployment is disabled for main and rebuild/growth. Preserve the Render skip directive on merge.

## Container and delivery hardening

PR #381 replaces the failing Debian image with digest-pinned Node 24/Alpine 3.25, updates OS packages and removes npm/Yarn. Hosted native, container/browser and image-scan jobs passed for 142202b. The earlier scan had 12 OS and 23 Node-package high/critical entries. No exclusions or relaxed thresholds were added. The later revision adds cursor-bounded private feeds, an encrypted transactional outbox, a restricted delivery process and a one-minute recovery cooldown. Local API recovery, trading flow, mailbox delivery and direct policies passed after adapting audit assertions to pagination. Final hosted revision and merge evidence will be recorded in docs/qa/CONTAINER_HARDENING.md. Deployment remains disabled.

Final hardening evidence is in docs/qa/CONTAINER_HARDENING.md. PR #381 contains the container, private feed and worker changes. The final hosted job links remain on that PR. Preserve the Vercel disabled branches and the Render skip directive when merging. Outstanding external and trust-boundary gates remain in BLOCKERS.md.

## Independent authentication milestone

PR #382 separates trusted authentication operations from the marketplace database role. Local direct grant tests, four readiness tests, 20 focused checks, the existing multi-role browser journey and a new MFA browser journey passed. Account enrollment, recovery-code reuse denial, factor replacement, optional disable and session revocation are covered. The private restore drill and first-application/reapply upgrade drill passed. See docs/qa/AUTH_MILESTONE.md and the PR for final hosted checks. Deployments remain disabled.

## Controlled integration milestone

Merged authentication checks passed on main at da59bad. Controlled email now supports explicit loopback SMTP capture and a TLS-only test transport restricted to a configured recipient. Encrypted jobs carry token expiry. Razorpay test API, raw webhook signatures and a restricted reconciliation worker are exercised with injected fixtures. Provider checkout is deliberately unavailable in the running app until the remaining activation gates are satisfied. No private credentials, external email, provider calls or deployment were used. See docs/qa/INTEGRATION_MILESTONE.md for evidence.

## Provider checkout milestone

Owner checkout preparation, bounded private checkout/payment state, raw signed webhook ingress and a separate payment worker are now connected. Provider fixtures passed the complete API and browser journey without network calls. Database mode is checked before app startup and worker processing. Marketplace entitlements can no longer be updated directly; the atomic simulator function refuses provider databases. Production, external messages and credential-backed provider validation remain gated. See docs/qa/PROVIDER_CHECKOUT.md and the milestone PR for validation evidence.

## Subscription lifecycle and fixes · 27 December 2026

Owners can request a cancellation or refund review. Admins record a decision. Neither action changes money or access. `provider-ops.js` adds audited `inspect`, `retry_event`, `bind_intent` and `clear_review` operations.

Fixed: a closed subscription no longer blocks a new checkout. A new invitation reactivates a revoked sales member and clears that member's MFA factors. The billing status shows labels for review holds and paused subscriptions.

Local checks passed: unit checks, lint, the native API and browser journeys, and the restore, authentication upgrade and provider drills. The container job was not run locally. Nothing was pushed or deployed.

## Pilot basics · 27 December 2026

Suppliers can edit and soft delete listings. Hash routes keep the page across reload and browser Back. Organizations get in-app notifications for a new inquiry, a new quotation and an accepted quotation. Read state is shared by the organization. No email or push notification is sent. Local unit, browser and drill checks passed. The container job was not run locally.

## Workspace additions · 27 December 2026

Added listing photos, a dashboard, inquiry messages, a private lead pipeline, supplier ratings, saved suppliers, business suspension, quotation revisions, an organization data download and a dark theme. Each slice passed the local suite before its commit.

## Public website · 27 December 2026

The public website is at `/` and the workspace is at `/app/`. It has seven prerendered pages, a 3D carton story, working demos, a calculator, light and dark themes, a motion control and anonymous daily totals for admins. Prices come from `backend/growth/plans.js`. See the [regression report](docs/qa/LANDING_PAGE_REGRESSION_REPORT.md), [performance](docs/qa/FRONTEND_PERFORMANCE_REPORT.md) and [requirements](docs/design/LANDING_PAGE_PRD.md).

Open: mobile home performance varies between runs. No approved legal text, contact channel or public address exists, so indexing is off. Nothing was pushed or deployed.

## Phase 3 · 28 December 2026

All Phase 3 modules are merged into `rebuild/growth` on this computer: serverless runtime, subscriptions, CRM, catalog, procurement, inbox, private files, advertising center, admin console, account recovery, engagement engine, workspace and membership. Nothing was pushed, deployed or bought.

An agent reviewed security and found 23 problems in two rounds. Another tested the product and found 33. One, QA-15, is open. The state of each one is in the [security audit](docs/security/SECURITY_AUDIT.md) and the [defect register](docs/qa/QA_DEFECT_REGISTER.md). The [execution report](docs/agent-team/EXECUTION_REPORT.md) sums up the phase. Test evidence is in the [regression report](docs/qa/REGRESSION_REPORT.md). Levels and gates are in [release readiness](RELEASE_READINESS.md).

To resume, read the [task list](docs/agent-team/TASK_DEPENDENCIES.md). A protected preview runs since 29 December 2026. The next step needs the owner: sign in to the preview, and approve the push.
