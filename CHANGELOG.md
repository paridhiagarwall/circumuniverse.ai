# Unreleased · Growth pilot

- Added isolated industrial marketplace, company review, storefronts, physical and digital offers, RFQs, orders, CRM, subscription simulator and managed sponsorship sandbox.
- Added SQL bootstrap, development fixtures, local launcher, API collection, automated journeys, performance probes, release gates and planning evidence.
- Fixed legacy OTP verification and refreshed compatible dependency locks. See [results](docs/qa/RESULTS.md).

## Unreleased · Readiness

- Added restricted database role, session-scoped row policies, sales invitations, contact confirmation, recovery and privileged sign-in.
- Added replay protection, quote freight, RFQ expiry, campaign ledger, signed sandbox billing and restore tests.
- Isolated service dependencies and updated container bootstrap and QA. See [readiness evidence](docs/qa/READINESS.md).

## Container and reliability hardening

- Replaced the vulnerable base image and removed runtime package managers.
- Added bounded private feeds, durable encrypted account-message delivery and a recovery cooldown.
- Retained hosted image-scan artifacts and updated deployment and restore instructions.

## Independent authentication

- Restricted marketplace database authority and added a separate authentication pool.
- Added independent MFA factors, enrollment, replacement, one-use recovery codes and session revocation.
- Added upgrade, database-boundary, UI and recovery regressions and operator guidance.

- Fixed a reproduced lock-order deadlock between marketplace and authentication audit writes.

## Public website and workspace additions

- Added a public website at `/` with a 3D carton story and working demos. The workspace moved to `/app/`.
- Added anonymous daily website totals, visible to administrators.
- Added photos, dashboard, messages, pipeline, ratings, saved suppliers, suspension, quotation revisions and data download.
- Fixed Safari loading no scripts or styles over local HTTP.

## Phase 3

- Added a serverless runtime with shared limits and a job endpoint.
- Added trial, annual terms, exact upgrade prices, seats and refund records.
- Added CRM contacts, deals and tasks, with import, export and deletion.
- Added product details, tiers, variants, import and comparison.
- Added request changes, invitations, quotation revisions, order steps, verified ratings, inbox and private files.
- Added the advertising center with proposals, creatives, budgets and sourced results.
- Added the admin console with roles, approvals by a second person, support, flags and account recovery.
- Added events, segments, a visual journey builder, analytics and customer health.
- Added a new workspace with grouped navigation, quick find and phone layouts.
- Kept new accounts closed until their email is confirmed.
- Fixed all 23 security findings and 26 of 27 defects from the QA review.
