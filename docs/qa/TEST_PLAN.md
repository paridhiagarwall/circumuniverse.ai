# Growth test plan

## Entry conditions

Use a disposable private PostgreSQL 17 instance with database and schema named growth. Confirm the host independently. The guard in [db.js](../../backend/growth/db.js) checks the database name, environment and presence of PGHOST, not host ownership. Never reuse legacy connections or shared data.

1. Verify development or test mode, [001.sql](../../backend/growth/001.sql) applied and [seed.js](../../backend/growth/seed.js) applied once to a fresh fixture. Seed uses a private DEMO_PASSWORD of 16–72 characters. Compose health alone does not establish schema or seed readiness.
2. Confirm the Growth service at http://127.0.0.1:4317 and a matching Growth UI build for browser work. GET /health should return 200 and ok true. Check seed visibility separately. Missing UI blocks browser acceptance.
3. Separate cookie stores for every actor. Seed addresses use the following local parts at example.test. Use a unique run suffix for new businesses, emails, listings and RFQs.

| Actor | Fixture and intended scope |
|---|---|
| owner, sales | Forma Works, shared supply data. Sales cannot change billing |
| vendor | Relay Systems owner, independent supplier |
| buyer, procurement | Cobalt Mills and Eastline Packaging, independent buyers |
| admin, ads | Platform verification and oversight versus campaign operations |

## Execution order

1. Establish [API coverage](API_TEST_REPORT.md) on its own fixture. The flow persists writes and can change search results. Use a separate clean fixture for manual work.
2. Follow [J1–J7](UAT_REPORT.md) in order. Keep the first listing visible until J6. Capture denials immediately before audit events roll off.
3. Run [security checks](SECURITY_TEST_REPORT.md) and [performance scenarios](PERFORMANCE_TEST_REPORT.md) separately from functional checks to avoid rate-limit interference. Review [open questions](BUG_REPORT.md) before sign-off.
4. For expiry cases prepare synthetic records immediately before and after the cutoff on separate fixtures. Compare server timestamps. For recovery use an approved disposable snapshot restored to a separate instance and reconcile order, payment and event IDs. No user deletion workflow was found.
