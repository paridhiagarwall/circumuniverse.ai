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
