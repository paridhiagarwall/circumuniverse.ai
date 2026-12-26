# RELEASE PLAN

1. Engineering provisions independent disposable storage, synthetic buyers, two verified suppliers, a vendor, manager and admin. Record build, schema, plan configuration and baseline counts. Disable external effects.
2. QA runs [cases](ACCEPTANCE_CRITERIA.md) for MVP rows plus J1–7 in Playwright with separate contexts. Save traces, screenshots, scoped audit IDs and reproducible failures. A skipped case blocks sign-off. Verify [quality gates](NON_FUNCTIONAL_REQUIREMENTS.md).
3. Product reconciles CRM, quote winner, quota, report and audit with fixtures. Security reviews denials. Require all mandatory checks passing and no unresolved critical or high defects.
4. On leakage, lost audit, incorrect entitlement or unexpected spend, halt writes, isolate affected scope, retain evidence and revert to last compatible build. Restore disposable snapshot if needed, reapply deletions and replay idempotent events. Repeat gates before reopening.
5. Sandbox approval confers no live authority. Require separate legal, security, operational and user approval for external effects. Apply [roadmap gates](PRODUCT_ROADMAP.md) before later releases.
