# Growth sandbox QA strategy

This is a source review and execution plan for rebuild/growth. No execution or acceptance is implied. [RESULTS.md](RESULTS.md) is maintained separately by the evidence owner. Match evidence to the exact working tree, including uncommitted changes. Legacy results cannot qualify this runtime.

Start with the [test plan](TEST_PLAN.md). Trace brief §21 journeys J1–J7 through the [manual cases](UAT_REPORT.md) and [browser coverage map](E2E_TEST_REPORT.md). Use the [regression suite](REGRESSION_SUITE.md) to choose checks after a change.

## Decision rules

- Prioritize tenant privacy, single-order integrity, plan enforcement and spending authority. Stop on private data exposure or corrupt writes. Preserve redacted evidence and isolate the fixture.
- Check rules at three levels. Unit tests should cover price and quota boundaries, expiry and allowed transitions. Exercise real HTTP transactions against isolated PostgreSQL for authorization, conflicts and rollback. Independently verify user outcomes in browsers. The reviewed flow is integration coverage only.
- Require passing evidence for each designated journey, no open blocker or critical functional defect, no unresolved critical or high security issue, no exposed secrets or unauthorized tenant access, and tested financial calculations. A missing capability needs an explicit scope decision. A partial substitute cannot pass the original requirement.
- Require a production build, type-check, lint or documented lint exceptions, working core navigation and WCAG 2.2 AA review. Record missing tooling as a gap. Target ≥80% critical module coverage where feasible and document uncovered branches. A successful HTTP run supplies no coverage percentage.
- Keep failed, blocked, skipped and unexecuted cases distinct. Retain initial failures alongside reruns. Record case ID, revision, environment, timestamp, actor, fixture IDs, expected and actual behavior, redacted artifact links, defect and retest disposition in the evidence record.

No live payments, campaigns, messages or production changes. Sandbox acceptance cannot establish production readiness.
