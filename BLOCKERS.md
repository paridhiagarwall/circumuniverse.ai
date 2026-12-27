# Release decision · Hold production

The build deliberately refuses production mode. [Local evidence](docs/qa/READINESS.md) covers synthetic workflows only.

|Gate|Remaining work|
|---|---|
|Infrastructure|The pinned replacement image passed hosted native, container/browser and full-image vulnerability checks. The final PR #383 image also reported zero high/critical vulnerabilities and secrets. Verify the checkout milestone image and rehearse operational cutover against isolated staging. Provision monitored storage, protected secret rotation and alerts.|
|Identity and trust|The local mailbox and locally generated codes demonstrate control flow. Independent factor enrollment, recovery codes, local TLS/Secure cookies and session revocation are implemented. Controlled SMTP delivery and private loopback capture are implemented with token expiry. Require credential-backed external delivery, reviewed business evidence, privileged operator recovery, public-domain TLS and independent security review.|
|Financial|The same process signs and verifies sandbox settlements. Offline raw-signature verification, a test-only API adapter and isolated reconciliation worker are implemented. Owner checkout UI/API, raw signed webhook ingress, a separate payment worker and replay-safe settlement are wired. Direct runtime entitlement writes are revoked; the atomic simulator function refuses provider-configured databases. Credential-backed provider validation, public staging ingress and operator reconciliation remain open. No independent key custody, scheduled collection, dunning, proration, chargeback or tax validation. Campaign spend is manual. No provider delivery, impression proof or attributed return.|
|Operational safety|Validate full authorization coverage, retention, privacy and deletion obligations. Private feeds are bounded and a local sustained read test passed. Measure broader datasets, authenticated writes and error recovery, and complete accessibility testing with assistive technology. Review remaining legacy dependency advisories and historical test fixture findings.|
|Commercial|No interviews, observed renewal demand, legal signoff or real advertising consent. Obtain approval before outreach or live service activation.|

Keep production changes, payments, external messages and advertising disabled until separately approved.

Marketplace identity now derives from a valid, non-disabled session. The marketplace role cannot read password hashes, create sessions or modify passwords; a separate trusted growth_auth connection handles those operations. Independent factors are random per account, encrypted at rest, and recoverable only with one-use codes or a separately reviewed operator process. The authentication credential and full server process remain trusted and require production secret custody and an independent review. Demo plaintext factor fixtures must stay isolated.

Refund events are not subscribed. The webhook accepts subscription events only, so a refund made after settlement is seen only if that payment is fetched again. Decide the refund policy and add `refund.*` handling before live payments. To release a review hold, an operator runs `provider-ops.js clear_review <intent>` with `GROWTH_OPERATOR` and `GROWTH_OPERATOR_REASON`.

## Phase 3

[Release readiness](RELEASE_READINESS.md) lists the open gates for a preview and for a launch. Partial and repeated refund events are now handled and tested with a fake provider. The refund policy still needs approval.
