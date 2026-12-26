# Regression selection

| Trigger | Required checks |
|---|---|
| Fresh build smoke | Health, anonymous seed search, separate buyer and owner login, fresh inquiry, qualification, logout and private state removal |
| Identity or state sanity | A1, A3, J6, J7 and S1–S4 |
| Catalog or CRM sanity | J1, J3, A2–A4, hidden listing and ownership checks |
| Procurement sanity | J2, A5–A6, J7 with opposing buyer |
| Membership or advertising sanity | J4–J5, A7–A9 and sales denial |
| Release candidate | All [API cases](API_TEST_REPORT.md), [journeys](UAT_REPORT.md), [security checks](SECURITY_TEST_REPORT.md), [browser matrix](E2E_TEST_REPORT.md), [load plan](PERFORMANCE_TEST_REPORT.md) and [gates](TEST_STRATEGY.md) |

## Recovery and unavailable features

- Interrupt a read and reconnect. Require recoverable feedback and consistent refreshed state. After a lost write response, inspect state before retry. Duplicate leads and quotes have unique constraints. RFQ and campaign creation lack a general retry key. Check for duplicate intent on refresh.
- Exercise simultaneous storefront edits in separate sessions and record overwrite behavior. Reconcile restored data per [test plan](TEST_PLAN.md).
- The reviewed Growth routes lack uploads, bulk import, provider callbacks, automatic renewals, dunning, proration, self-service deletion and external delivery. Track invalid and oversized files, duplicate or reordered webhooks, renewal anchors, failed integrations and bounded retries as deferred requirements. A JSON size check or stale revision cannot qualify these features.
