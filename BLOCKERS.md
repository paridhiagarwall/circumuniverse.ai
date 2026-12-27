# Release decision · Hold production

The build deliberately refuses production mode. [Local evidence](docs/qa/READINESS.md) covers synthetic workflows only.

|Gate|Remaining work|
|---|---|
|Infrastructure|The pinned replacement image passed hosted native, container/browser and full-image vulnerability checks. Verify the final combined revision in PR #381 and rehearse operational cutover against isolated staging. Provision monitored storage, protected secret rotation and alerts.|
|Identity and trust|The local mailbox and locally generated codes demonstrate control flow. Require verified delivery, secure factor enrollment and recovery, TLS and Secure cookies, reviewed business evidence, verified external delivery retries, independently enrolled factors and scoped privileged administration and independent security review.|
|Financial|The same process signs and verifies sandbox settlements. No provider webhook, independent key custody, scheduled collection, dunning, proration, chargeback or tax validation. Campaign spend is manual. No provider delivery, impression proof or attributed return.|
|Operational safety|Validate full authorization coverage, retention, privacy and deletion obligations. Private feeds are bounded and a local sustained read test passed. Measure broader datasets, authenticated writes and error recovery, and complete accessibility testing with assistive technology. Review remaining legacy dependency advisories and historical test fixture findings.|
|Commercial|No interviews, observed renewal demand, legal signoff or real advertising consent. Obtain approval before outreach or live service activation.|

Keep production changes, payments, external messages and advertising disabled until separately approved.

The database session, role and tenant projections reduce missing-filter mistakes. Pre-authentication login/reset still trusts the application role's password verification and actor context; it is not a boundary against complete application database credential compromise. Before public release, narrow those grants and provision independent, revocable per-account second factors. Current privileged codes and outbox encryption derive from a protected local sandbox secret.
