# Controlled integration milestone

The running application remains a local synthetic pilot. No provider credentials were supplied. No external API calls, SMTP sends or deployments were made.

## Delivered

- Nodemailer 11.4.1 is pinned in the minimal Growth runtime. The production dependency audit reports zero vulnerabilities.
- Existing transactional encrypted outbox supports explicit local capture and controlled SMTP test modes. New encrypted messages expire after 15 minutes for recovery, 30 minutes for confirmation and one day for invitations. Expired messages are deleted before delivery. Legacy messages lacking token expiry cannot enter SMTP.
- Capture tests use actual Nodemailer against a private disposable loopback listener. Message IDs remain stable across retries. SMTP acceptance can repeat after a crash before database commit; inbox delivery remains unverified.
- Razorpay test adapter rejects live keys, checks monthly INR plan values, limits response sizes/timeouts and never automatically retries subscription creation. Raw webhook verification checks signatures and account binding and drops unrelated data. All contract tests inject provider responses.
- Migration 011 creates restricted payment-processing tables and a separate trusted worker role. Reconciliation fetches independently supplied subscription/payment/invoice records and validates their binding before storing a settlement. Offline/private-database tests cover duplicates, invalid records and role restrictions.

## Validation

Local verification passed 42 focused checks including activation and worker safeguards, four database-backed readiness cases, the full trading flow, the audit-lock concurrency case, restore rollback/recovery, authentication migration replay and browser accessibility smoke. Existing identity/billing/MFA coverage remains 98.87% lines and 92.09% branches. Four private-database payment scenario cases passed, including tenant/column denials, settlement replay, mismatched invoice rollback, retry exhaustion, cross-plan denial, stale claim recovery and successful binding after recovery. Hosted native, container/browser, image and legacy checks must pass on the published revision before merging. Exact results are available on the milestone pull request.

## Remaining activation gates

There is no public provider webhook endpoint or checkout UI wired to these modules. Server startup rejects provider activation, and the worker CLI refuses to construct an implicit network client. Runtime organization plan writes remain available to the existing simulator and must be separated before enabling independent payment entitlements. Cross-plan paid changes, refunds, dunning, tax, independent secret custody and operator reconciliation are outside this milestone. No real payment is possible through this new path.

Supply private Razorpay test configuration through a local file path rather than chat. Required names are documented in RAZORPAY_CONTRACT.md. Real SMTP needs private connection settings, a controlled recipient and explicit send authorization. Public TLS, monitored staging infrastructure, business review, operational/legal/privacy review and observed commercial demand remain listed in BLOCKERS.md.

Deployment holds are unchanged. Vercel Git deployments remain disabled for main and rebuild/growth. Publish and merge messages include [skip render].
