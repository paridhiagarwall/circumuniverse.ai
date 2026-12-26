# Technical debt and release dependencies

Priorities reflect possible customer impact and evidence gaps at `8144f48`. They are recommendations, not observed test failures.

| Order | Work and rationale | Dependency and completion evidence |
|---|---|---|
| 1 | Align optional identity and active-workspace selection. Separate checks currently allow different outcomes after session or membership changes. | Agree on guest and reselection behavior. Extend sessions, tenantContext and tenantIsolation tests per [security baseline](SECURITY_BASELINE.md). |
| 2 | Separate document access from public media delivery. Retain upload signature validation and ownership checks. | Inventory existing URL formats without copying customer data. Demonstrate legacy document access for owners and denial for unrelated users before changing storage policy. |
| 3 | Reconcile schema creation and upgrades. `backend/server.js` calls syncDb before assertTenantSchema and default records. `models/index.js` uses sync with alter disabled. `scripts/migrationRunner.js` runs sorted SQL transactionally and records filenames in _migrations. Startup does not prove migration parity. | Compare a fresh schema with a synthetic legacy upgrade through saas-11, including earlier add/fix scripts. Verify constraints, ownership, invoice counters, role permissions and repeat-run behavior. Rehearse restore. Never mark scripts applied based on filenames alone. |
| 4 | Close CI coverage gaps. Existing browser specs are outside the inspected CI workflow. JavaScript has no dedicated root type-check script. | First isolate service targets. Gate checkout and isolation smoke cases, then expand. Evaluate incremental JS checking and record existing diagnostics separately. |
| 5 | Align installation and recovery procedures. Render uses npm install while CI uses npm ci. Backup workflow presence gives no restore evidence. | Validate locked installs in the target Node environment before switching. Document a successful isolated restore and ownership checks. |
| 6 | Reconcile historical documentation. The prior report describes a rehearsal through saas-09 and separate saas-10 work. The tree includes saas-11 custom roles. | Link current migration evidence, baseline and feature acceptance cases from the maintained docs. Preserve old reports as dated evidence. |

Keep the existing stack while these items are resolved. No measured performance or maintainability evidence in this review justifies replacing it.
