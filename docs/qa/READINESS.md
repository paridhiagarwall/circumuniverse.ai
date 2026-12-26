# Readiness verification · 27 December 2026

Local PostgreSQL 17 and Node 26.7. These findings supersede pre-integration notes in earlier QA reviews. The complete release gate remains open.

## Executed locally

- Installed the separate backend/growth dependency tree. npm audit --omit=dev reported zero advisories across 87 audited packages. Legacy backend retains two moderate runtime entries and five including development. The first isolated legacy copy omitted frontend locale imports. With src present and synthetic gateway settings, 79 files and 917 tests passed. The legacy Playwright password fixture was subsequently randomized. That legacy browser suite has not been rerun.
- bash growth/local.sh built the UI, migrated fresh databases and launched the restricted server. The migration account ran backend/growth/isolation.sql on disposable seeded data before history creation. Foreign reads and inserts, false role hints, missing context and pool reset checks passed. The owner and runtime are distinct. The role still trusts the service to authenticate credentials and issue sessions. These tests do not certify hostile database-client resistance.
- node --test backend/growth/flow.js passed one integrated scenario. Covered confirmation, rejection, resubmission, stale versions, permissions, consent, plan limits, renewal races, signed settlement retries, reconciliation, cancellation, refund, competing order acceptance and sales invitation, misuse and revocation. An intermediate PostgreSQL parameter inference failure required an explicit text cast on the optional review reason.
- node --test backend/growth/readiness.js passed 3/3 against a test-only private socket. Covered reset supersession, reuse, account privacy, session invalidation and expiry, idempotency conflicts, freight validation, expired demand and privileged sign-in denial. Recovery initially failed the member policy and passed after correction.
- Node coverage for billing.js, identity.js and totp.js measured 98.08% lines and 92.86% branches combined. Three unit entries passed. Thresholds apply to this subset only.
- node growth/journey.mjs passed in Chromium after normalizing synthetic mailbox lookups to lowercase. Covered contact confirmation through review, lead, order, membership, placement, moderation and cross-tenant denial. Team invitation and password recovery were checked at API level. node growth/accessibility.mjs passed marketplace, sign in, registration and offline retry at phone width. No WCAG certification.
- bash growth/restore-drill.sh passed with the current migration chain. The injected index error demonstrated transactional rollback. A subsequent clean restore verified linked data and permissions. The fresh demo health endpoint returned success, history.js created synthetic transactions and one campaign ledger record was confirmed.
- Compose and Actions YAML were parsed locally. Docker and hosted CI remain unexecuted. See [release blockers](../../BLOCKERS.md).

## Reproduce

Use [the native launcher](../deployment/DEPLOYMENT_GUIDE.md) with a fresh private directory for each test run. Set DEMO_DIR to its printed directory. Run from the project root in another terminal with the PostgreSQL tools on PATH. Never use a shared database. These tests create records and deliberately expire synthetic sessions.

```sh
export PGHOST="${DEMO_DIR:?}" PGDATABASE=growth NODE_ENV=test
export GROWTH_URL=http://127.0.0.1:4327 GROWTH_MAILBOX="$PGHOST/mail"
export DEMO_PASSWORD="$(cat "$PGHOST/pass")" GROWTH_MFA_SECRET="$(cat "$PGHOST/mfa")"
psql -X -v ON_ERROR_STOP=1 -f backend/growth/isolation.sql
node --test backend/growth/readiness.js backend/growth/flow.js
node growth/accessibility.mjs
sleep 31
node growth/journey.mjs
bash growth/restore-drill.sh
```

The wait avoids replaying a consumed MFA window. Test secrets and traces belong in private temporary storage only.
