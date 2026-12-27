# Container and reliability verification

## Container findings

The previous Debian image scan reported 12 operating-system high/critical entries and 23 high Node-package entries, largely in the bundled npm toolchain. The revised final image uses official Node 24 Alpine 3.25, pinned to digest deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f. It updates Alpine packages before installing the locked Growth dependencies, then removes npm, Yarn and their global trees. The builder keeps the tools required to build the UI. No vulnerability exclusions or reduced severity gates were added.

Hosted run [52048502476](https://github.com/paridhiagarwall/circumuniverse.ai/actions/runs/52048502476) passed native, container/browser and source checks for the image replacement. The JSON image artifact from [52049194163](https://github.com/paridhiagarwall/circumuniverse.ai/actions/runs/52049194163) identifies Alpine 3.25.1, reports no high/critical vulnerabilities across OS and Node targets, and no detected secrets. This artifact is retained for seven days. The same run caught a missing delivery-worker healthcheck during Compose startup. A later container test invocation also tried to generate TLS fixtures without an OpenSSL CLI. Certificate fixture checks remain in the native job; the production image retains only the Node TLS runtime. The heartbeat correction and subsequent changes are covered by the final checks on [PR #381](https://github.com/paridhiagarwall/circumuniverse.ai/pull/381). No application image is published or deployed by these jobs.

## Reliability changes

- Private feeds return at most 25 items, with an extra row to detect a next page. Cursors preserve descending IDs or ascending quote total/ID ordering, and request-specific quote navigation is available. Labels identify page-only totals.
- Recovery, confirmation and invitation messages enqueue encrypted payloads inside their database transactions. A separate restricted role publishes to the private local mailbox, with atomic exclusive filenames, retry backoff, five-attempt cap and one-day cleanup. The worker heartbeat updates after a successful pass and is checked by Compose.
- Recovery requests within one minute preserve the existing valid token. The response remains generic. Per-IP throttling remains enabled.
- The runtime cannot read its own queued payloads. The delivery role has no member/session read access. Local direct policy checks exercised foreign enqueue denial, session context spoofing and role privileges.
- The deployment and recovery instructions now include the worker identity, password, mailbox volume and encryption-secret requirements.

## Local verification

Eleven focused feed, billing, identity, Razorpay and outbox checks passed, including four worker tests. Coverage for billing, identity and TOTP measured 98.08% lines and 91.89% branches combined; this is not application-wide coverage. Four readiness tests passed with PostgreSQL, including 60 synthetic RFQs, cursor traversal without duplicates and denial of a copied cursor under another buyer.

The trading flow, invitations, revocation, password recovery and Chromium journeys passed with a running worker. The phone smoke checks passed. An initial audit assertion assumed all events fit on one page; it now follows the cursor and still requires a recorded denial. A repeated local run hit the intended login limiter; independent suites now run with a fresh limiter window. The updated restore drill passed checksum, injected restore failure rollback, clean retry and grant/data checks with migration 008 included.

## Remaining gates

[BLOCKERS.md](../../BLOCKERS.md) remains authoritative. The local mailbox does not establish external email delivery, the Razorpay fixtures do not establish provider settlement, and shared local MFA derivation does not establish independently enrolled factors. The runtime database role still trusts application authentication for its pre-authentication operations. Broader workload, privacy/legal review, production secret custody, monitoring and cutover require their own evidence. Local load and smoke tests do not establish production capacity or accessibility conformance.
