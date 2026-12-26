# Release decision · Hold production

The build deliberately refuses production mode. [Local evidence](docs/qa/READINESS.md) covers synthetic workflows only.

|Gate|Remaining work|
|---|---|
|Infrastructure|Docker and hosted CI have not run here. Execute the workflow on a clean runner, verify the container scan and rehearse rollback and restore against isolated staging. Provision monitored storage, protected secret rotation and alerts.|
|Identity and trust|The local mailbox and locally generated codes demonstrate control flow. Require verified delivery, secure factor enrollment and recovery, TLS and Secure cookies, reviewed business evidence, durable notification retries, scoped privileged administration and independent security review.|
|Financial|The same process signs and verifies sandbox settlements. No provider webhook, independent key custody, scheduled collection, dunning, proration, chargeback or tax validation. Campaign spend is manual. No provider delivery, impression proof or attributed return.|
|Operational safety|Validate full authorization coverage, retention, privacy and deletion obligations. Bound large private feeds, measure sustained traffic and error recovery, complete accessibility testing with assistive technology. Review remaining legacy dependency advisories and historical test fixture findings.|
|Commercial|No interviews, observed renewal demand, legal signoff or real advertising consent. Obtain approval before outreach or live service activation.|

Keep production changes, payments, external messages and advertising disabled until separately approved.
