# Test cases for the SaaS transformation

Generated from the real Vitest run (JSON report) of the integration branch; nothing here is hand-written or assumed. Each row is one automated test in a file **added by this program**. The other 563 tests in the suite pre-date it and still run.

- Test files in the suite: 73; tests: 849; failed: 0.
- New scenarios documented below: **286**. The program target was 300; this is short of it (see `REQUIREMENT_TRACEABILITY.md` for what is not built and therefore not tested).

Columns: ID, Module, Requirement (see `PRODUCT_REQUIREMENTS.md`), Scenario (the test name, which states precondition, action and expected result), Type, Priority, Automation (all Vitest + Supertest), Execution status (from the run), File. Test data and steps are in the named file, which is the source of truth.

| ID | Module | Requirement | Scenario | Type | Priority | Status | File |
|---|---|---|---|---|---|---|---|
| CU-0001 | AI | R-A1, R-A2, R-A4, R-A5 | Circumly: workspace scope names only the caller workspace and carries nothing from another tenant | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0002 | AI | R-A1, R-A2, R-A4, R-A5 | Circumly: workspace scope ignores an injected attempt to change role, email, tenant or password | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0003 | AI | R-A1, R-A2, R-A4, R-A5 | Circumly: metering and limits counts every provider call against the tenant, and a retry counts as a second call | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0004 | AI | R-A1, R-A2, R-A4, R-A5 | Circumly: metering and limits refuses before calling the model once the monthly allowance is used, without touching other tenants | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0005 | AI | R-A1, R-A2, R-A4, R-A5 | Circumly: metering and limits does not count a request refused for configuration, and a failing provider is not billed | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0006 | AI | R-A1, R-A2, R-A4, R-A5 | Circumly: metering and limits a lapsed subscription stops the assistant but never touches stored data | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0007 | AI | R-A1, R-A2, R-A4, R-A5 | Circumly: metering and limits shows AI usage on the workspace screen | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0008 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant is for people who can write products only | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0009 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant returns a validated draft, meters it, and writes nothing else | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0010 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant drops a "Hindi" name that is not in Hindi letters, and says so | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0011 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant caps and cleans what the model sends back | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0012 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant handles an unusable model answer and a provider outage without billing them as drafts | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0013 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant validates input | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0014 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant uses only this workspace's category names and treats owner text as data | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0015 | AI | R-A1, R-A2, R-A4, R-A5 | AI product assistant respects the plan: refused when the monthly allowance is used or the plan lapsed | Security | P0 | Passed | aiScope.p0.test.js |
| CU-0016 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) only people who manage fields may define them; validates key, type and options | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0017 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) the key cannot change; other fields can; a choice field must keep options | Negative | P1 | Passed | catalogueModels.p0.test.js |
| CU-0018 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) a product stores values for the workspace fields, validated by type, options and required | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0019 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) a failed attribute check creates no product at all | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0020 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) values show on the product page and list, hidden fields do not, and updates can change or clear them | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0021 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) filters the catalogue by a workspace field, case-insensitively | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0022 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) deleting a field removes its values and says how many products were affected; the public list shows visible fields only | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0023 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) seeds from an industry template without touching existing fields, and is repeatable | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0024 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) new automotive workspaces start with the template fields | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0025 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | configurable product fields (attributes) another workspace's fields are invisible and cannot be used or changed | Negative | P1 | Passed | catalogueModels.p0.test.js |
| CU-0026 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | suppliers permissions: inventory manages, finance only reads, sales/viewer/customers are refused | Negative | P1 | Passed | catalogueModels.p0.test.js |
| CU-0027 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | suppliers validates contact details | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0028 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | suppliers links products with a supplier code and cost, lists them, and never exposes cost to customers | Negative | P1 | Passed | catalogueModels.p0.test.js |
| CU-0029 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | suppliers deleting a supplier removes its links but not the products | Negative | P1 | Passed | catalogueModels.p0.test.js |
| CU-0030 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | suppliers is private to its workspace | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0031 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | suppliers search and status filters work, and changes are audited | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0032 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | customer profiles stores payment terms, credit limit and notes, and shows them on the customer detail | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0033 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | customer profiles validates values and refuses people who may only read | Negative | P1 | Passed | catalogueModels.p0.test.js |
| CU-0034 | CATALOGUE/SUPPLIERS/CUSTOMERS | R-C2, R-C3, R-C4, R-C5 | customer profiles only works for customers of the same workspace, and is audited | Positive | P1 | Passed | catalogueModels.p0.test.js |
| CU-0035 | CONCURRENCY | R-I1, R-N2 | concurrent orders and stock two customers buying the last unit: exactly one wins, stock is never negative | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0036 | CONCURRENCY | R-I1, R-N2 | concurrent orders and stock twelve buyers for five units: exactly five orders, the rest refused, ledger matches | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0037 | CONCURRENCY | R-I1, R-N2 | concurrent orders and stock a larger order that does not fit is refused whole, and leaves stock for a smaller one | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0038 | CONCURRENCY | R-I1, R-N2 | concurrent orders and stock the same order request sent twice at once creates one order | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0039 | CONCURRENCY | R-I1, R-N2 | concurrent orders and stock an admin changing stock while customers order keeps the ledger consistent with the count | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0040 | CONCURRENCY | R-I1, R-N2 | concurrent quotation, role and status changes accepting the same quotation twice at once takes effect once | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0041 | CONCURRENCY | R-I1, R-N2 | concurrent quotation, role and status changes two admins changing the same role at once leave one valid role, never a broken membership | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0042 | CONCURRENCY | R-I1, R-N2 | concurrent quotation, role and status changes two admins applying different statuses to one order leave a status the rules allow | Concurrency | P0 | Passed | concurrency.p0.test.js |
| CU-0043 | SECURITY/PERFORMANCE | NFR | CORS preflight is cacheable by the browser tells the browser it may remember the answer for two hours | Security | P1 | Passed | corsPreflight.p0.test.js |
| CU-0044 | SECURITY/PERFORMANCE | NFR | CORS preflight is cacheable by the browser still refuses an origin that is not on the allowlist | Security | P1 | Passed | corsPreflight.p0.test.js |
| CU-0045 | I18N | R-S4 | Hindi locale has no empty translations | Regression | P2 | Passed | i18nLocale.p0.test.js |
| CU-0046 | I18N | R-S4 | Hindi locale keeps every {placeholder} from the English key in the Hindi text | Regression | P2 | Passed | i18nLocale.p0.test.js |
| CU-0047 | I18N | R-S4 | translate returns Hindi for a known key and falls back to English for an unknown one | Regression | P2 | Passed | i18nLocale.p0.test.js |
| CU-0048 | I18N | R-S4 | translate fills placeholders in both translated and untranslated text | Regression | P2 | Passed | i18nLocale.p0.test.js |
| CU-0049 | I18N | R-S4 | pickField uses Hindi only in Hindi mode and only when filled in | Regression | P2 | Passed | i18nLocale.p0.test.js |
| CU-0050 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | business signup a business account belongs to no workspace until it creates one | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0051 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | business signup refuses to create a workspace before the email is verified | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0052 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace creates tenant, owner membership, trial subscription, settings and a template catalogue | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0053 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace returns a token that works in the new workspace at once | Concurrency | P0 | Passed | onboarding.p0.test.js |
| CU-0054 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace a new workspace starts empty and cannot see the original business or another tenant | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0055 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace two businesses with the same name get distinct slugs | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0056 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace validates input | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0057 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace caps how many workspaces one person can own | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0058 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace requires a signed-in user | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0059 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | creating a workspace lists templates publicly | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0060 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | workspaces: listing and switching lists the caller workspaces and switches only to one they belong to | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0061 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | workspaces: listing and switching refuses to switch into someone else's workspace, and ignores a forged claim | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0062 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | customer signup into a workspace joins the named workspace as a customer and sees only its catalogue | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0063 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | customer signup into a workspace refuses an unknown or suspended workspace | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0064 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements Tenant 1 runs on the unlimited internal plan | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0065 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements a tenant with no subscription is restricted (fails closed) | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0066 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements enforces the product limit through the API and reports a machine-readable code | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0067 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements blocks a bulk import that would exceed the limit, and one when bulk import is not in the plan | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0068 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements limits team members but not customers when giving someone a staff role | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0069 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements limits orders per month but never counts a replayed request | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0070 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements meters AI usage per month against the plan | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0071 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements a lapsed trial gets a grace period, then is restricted; data is kept and an upgrade restores access | Concurrency | P0 | Passed | onboarding.p0.test.js |
| CU-0072 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements a suspended or cancelled subscription refuses new usage | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0073 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements a downgrade never deletes data: the tenant is over the new limit but keeps everything | Negative | P0 | Passed | onboarding.p0.test.js |
| CU-0074 | ONBOARDING/SUBSCRIPTIONS | R-O1, R-O2, R-F5, R-F6 | entitlements default plans carry no price until the owner sets one | Positive | P0 | Passed | onboarding.p0.test.js |
| CU-0075 | ORDERS | R-N1 | order state machine (rules) moves forward, may skip a forward step, never goes back | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0076 | ORDERS | R-N1 | order state machine (rules) cancels only before dispatch; any open order can fail; final states are final | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0077 | ORDERS | R-N1 | order state machine (rules) rejects unknown statuses | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0078 | ORDERS | R-N1 | order state machine (API) refuses an unknown status and leaves the order alone | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0079 | ORDERS | R-N1 | order state machine (API) refuses to reopen a cancelled or delivered order, and to go backwards | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0080 | ORDERS | R-N1 | order state machine (API) allows the normal path and a same-status no-op | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0081 | ORDERS | R-N1 | order state machine (API) still requires payment before dispatch | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0082 | ORDERS | R-N1 | order state machine (API) does not let the refund states be set by hand, but allows marking an offline payment received | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0083 | ORDERS | R-N1 | order state machine (API) bulk update reports each order separately when some moves are not allowed | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0084 | ORDERS | R-N1 | order state machine (API) cancelling gives tracked stock back once, and a second cancel is refused | Negative | P1 | Passed | orderState.p0.test.js |
| CU-0085 | PAYMENTS | R-F3, R-F4 | payment settings: secrets are encrypted and never shown stores keys encrypted, masks them in every response, and keeps them when the mask is sent back | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0086 | PAYMENTS | R-F3, R-F4 | payment settings: secrets are encrypted and never shown validates the key id format and requires key id and secret together; null clears a secret | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0087 | PAYMENTS | R-F3, R-F4 | payment settings: secrets are encrypted and never shown is limited to people who may change settings, and each workspace has its own | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0088 | PAYMENTS | R-F3, R-F4 | payment settings: secrets are encrypted and never shown refuses to save secrets when secure storage is not configured, and records only field names in the audit log | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0089 | PAYMENTS | R-F3, R-F4 | a business pays into its own gateway account, never the platform without its own keys a workspace cannot take online payment, and nothing is created at the gateway | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0090 | PAYMENTS | R-F3, R-F4 | a business pays into its own gateway account, never the platform uses the workspace's own key id, and a signature made with the platform secret is rejected | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0091 | PAYMENTS | R-F3, R-F4 | Razorpay webhook refuses a bad signature, an unknown workspace, and a workspace with no webhook secret | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0092 | PAYMENTS | R-F3, R-F4 | Razorpay webhook marks the order paid when the customer never came back, and records the payment | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0093 | PAYMENTS | R-F3, R-F4 | Razorpay webhook is idempotent: a repeated webhook, then the browser callback, change nothing more | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0094 | PAYMENTS | R-F3, R-F4 | Razorpay webhook handles the webhook arriving after the browser callback | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0095 | PAYMENTS | R-F3, R-F4 | Razorpay webhook two confirmations racing apply the payment exactly once | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0096 | PAYMENTS | R-F3, R-F4 | Razorpay webhook settles a scheduled order in two webhook payments with distinct payment ids | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0097 | PAYMENTS | R-F3, R-F4 | Razorpay webhook records a failed attempt without touching the order, and ignores events it does not handle | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0098 | PAYMENTS | R-F3, R-F4 | Razorpay webhook ignores an order id that does not belong to this workspace | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0099 | PAYMENTS | R-F3, R-F4 | Razorpay webhook does not reopen an order that was cancelled; it records the money so it can be refunded | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0100 | PAYMENTS | R-F3, R-F4 | Razorpay webhook reports a transient failure as 500 so the gateway retries | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0101 | PAYMENTS | R-F3, R-F4 | refunds two simultaneous refund requests refund once; the other is told it is already in progress or done | Concurrency | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0102 | PAYMENTS | R-F3, R-F4 | refunds a gateway failure leaves the order refundable again and does not mark it refunded | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0103 | PAYMENTS | R-F3, R-F4 | refunds cannot refund more than was paid, and cannot refund through another workspace | Failure Handling | P0 | Passed | paymentsTenant.p0.test.js |
| CU-0104 | RBAC | R-T4 | permissions table only staff roles have back-office access, customers have nothing | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0105 | RBAC | R-T4 | permissions table maps staff roles to the two-state value the UI understands | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0106 | RBAC | R-T4 | role-based access on real routes inventory manages stock and products but cannot refund, change settings or manage users | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0107 | RBAC | R-T4 | role-based access on real routes sales answers quotations and customers but cannot touch stock writes or catalogue | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0108 | RBAC | R-T4 | role-based access on real routes finance can refund and set HSN codes but cannot edit products | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0109 | RBAC | R-T4 | role-based access on real routes viewer reads but never writes | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0110 | RBAC | R-T4 | role-based access on real routes customer is refused every back-office route | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0111 | RBAC | R-T4 | role-based access on real routes owner and admin can do everything the table grants, e.g. read the audit log | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0112 | RBAC | R-T4 | role assignment an admin can assign any non-owner role and it takes effect on the next request | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0113 | RBAC | R-T4 | role assignment an admin cannot grant ownership or change an owner; an owner can | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0114 | RBAC | R-T4 | role assignment the last owner of a workspace cannot be demoted | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0115 | RBAC | R-T4 | role assignment rejects an unknown role and does not accept the old value in a way that grants more | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0116 | RBAC | R-T4 | legacy User.role no longer grants access a customer membership stays a customer even if the legacy column says admin | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0117 | RBAC | R-T4 | legacy User.role no longer grants access a staff membership is admin even if the legacy column says user | Authorization | P0 | Passed | permissions.p0.test.js |
| CU-0118 | PLATFORM | R-T6 | platform access control only listed, verified accounts are platform admins | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0119 | PLATFORM | R-T6 | platform access control with no PLATFORM_ADMIN_EMAILS configured nobody is a platform admin | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0120 | PLATFORM | R-T6 | platform access control a platform admin is not thereby a member of, or reader of, any tenant | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0121 | PLATFORM | R-T6 | platform access control a platform admin signing in is asked for a second factor | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0122 | PLATFORM | R-T6 | platform: tenants, status, subscriptions summary and listing come from real rows and support search and status filters | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0123 | PLATFORM | R-T6 | platform: tenants, status, subscriptions suspending needs a reason, locks members out at once, is audited, and reactivation restores access | Concurrency | P0 | Passed | platformAdmin.p0.test.js |
| CU-0124 | PLATFORM | R-T6 | platform: tenants, status, subscriptions changing a subscription validates input, records the change, and takes effect on limits | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0125 | PLATFORM | R-T6 | platform: plans lists plans and validates edits; an edit applies to tenants on that plan | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0126 | PLATFORM | R-T6 | platform: plans platform-wide events never appear in a tenant audit log | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0127 | PLATFORM | R-T6 | platform: plans plan prices and limits are plain data: unset price stays null | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0128 | PLATFORM | R-T6 | support access needs a real reason and a bounded duration | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0129 | PLATFORM | R-T6 | support access a grant gives read-only access to that tenant, is audited, and shows up in the tenant log | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0130 | PLATFORM | R-T6 | support access the grant covers only its own tenant | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0131 | PLATFORM | R-T6 | support access revoking or letting a grant expire ends access; someone else cannot revoke it | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0132 | PLATFORM | R-T6 | support access works on a suspended tenant so support can investigate | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0133 | PLATFORM | R-T6 | support access a customer or tenant admin cannot create or use grants | Authorization | P0 | Passed | platformAdmin.p0.test.js |
| CU-0134 | PRICING | R-P1, R-P2, R-P3 | pricing rules (precedence) uses the normal price with no break and no agreed price | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0135 | PRICING | R-P1, R-P2, R-P3 | pricing rules (precedence) uses the highest qualifying quantity break (existing behaviour preserved) | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0136 | PRICING | R-P1, R-P2, R-P3 | pricing rules (precedence) an agreed price replaces the normal price | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0137 | PRICING | R-P1, R-P2, R-P3 | pricing rules (precedence) a quantity break still applies when it is lower than the agreed price, never when it is higher | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0138 | PRICING | R-P1, R-P2, R-P3 | pricing rules (precedence) an agreed price above the normal price is honoured (the owner decided it) | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0139 | PRICING | R-P1, R-P2, R-P3 | pricing rules (precedence) rounds to paise and never produces drift | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0140 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API only people who can change prices may set them | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0141 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API validates the customer, the product and the amount | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0142 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API charges the agreed price to that customer only, recomputed on the server | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0143 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API a lower quantity break still wins, and a break never raises the price | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0144 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API editing an order reprices with the agreed price | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0145 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API removing the agreed price returns the customer to normal pricing; existing orders keep what they paid | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0146 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API lists agreed prices for admins, shows a customer only their own, and audits every change | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0147 | PRICING | R-P1, R-P2, R-P3 | agreed customer prices through the API another workspace cannot read or change these prices | Boundary | P0 | Passed | pricing.p0.test.js |
| CU-0148 | I18N/CATALOGUE | R-S4 | hasDevanagari accepts Hindi letters, including mixed with Latin codes and digits | Negative | P2 | Passed | productHindiName.p0.test.js |
| CU-0149 | I18N/CATALOGUE | R-S4 | hasDevanagari rejects English-only, blank and non-string values | Negative | P2 | Passed | productHindiName.p0.test.js |
| CU-0150 | I18N/CATALOGUE | R-S4 | product Hindi name must be written in Hindi letters creates a product whose Hindi name is the transliterated English name | Negative | P2 | Passed | productHindiName.p0.test.js |
| CU-0151 | I18N/CATALOGUE | R-S4 | product Hindi name must be written in Hindi letters rejects an English-only Hindi name on create, with guidance | Negative | P2 | Passed | productHindiName.p0.test.js |
| CU-0152 | I18N/CATALOGUE | R-S4 | product Hindi name must be written in Hindi letters rejects an English-only Hindi name on update but still allows other edits without one | Negative | P2 | Passed | productHindiName.p0.test.js |
| CU-0153 | I18N/CATALOGUE | R-S4 | product Hindi name must be written in Hindi letters bulk import reports a row with a missing or English-only Hindi name and does not fall back to the English name | Negative | P2 | Passed | productHindiName.p0.test.js |
| CU-0154 | PAYMENTS | R-F4 | the simulated pay endpoint cannot be used to skip payment in production is refused in production and the order stays unpaid | Security | P0 | Passed | simulatedPayment.p0.test.js |
| CU-0155 | PAYMENTS | R-F4 | the simulated pay endpoint cannot be used to skip payment in production can be switched on deliberately with ALLOW_SIMULATED_PAYMENTS | Security | P0 | Passed | simulatedPayment.p0.test.js |
| CU-0156 | PAYMENTS | R-F4 | the simulated pay endpoint cannot be used to skip payment in production still works outside production (tests and local demos) | Security | P0 | Passed | simulatedPayment.p0.test.js |
| CU-0157 | TENANT/MEMBERSHIP | R-T2, R-T3 | tenant context: registration and membership registering creates a customer membership in the default workspace | Authorization | P0 | Passed | tenantContext.p0.test.js |
| CU-0158 | TENANT/MEMBERSHIP | R-T2, R-T3 | tenant context: registration and membership a user can hold only one membership per tenant | Authorization | P0 | Passed | tenantContext.p0.test.js |
| CU-0159 | TENANT/MEMBERSHIP | R-T2, R-T3 | tenant context: registration and membership changing a role through the admin API keeps the membership role in step | Authorization | P0 | Passed | tenantContext.p0.test.js |
| CU-0160 | TENANT/MEMBERSHIP | R-T2, R-T3 | tenant context: resolution is server-side and fails closed resolves the workspace from membership for a signed-in user | Authorization | P0 | Passed | tenantContext.p0.test.js |
| CU-0161 | TENANT/MEMBERSHIP | R-T2, R-T3 | tenant context: resolution is server-side and fails closed rejects a valid account that has no active membership | Authorization | P0 | Passed | tenantContext.p0.test.js |
| CU-0162 | TENANT/MEMBERSHIP | R-T2, R-T3 | tenant context: resolution is server-side and fails closed rejects members of a suspended workspace | Authorization | P0 | Passed | tenantContext.p0.test.js |
| CU-0163 | TENANT/MEMBERSHIP | R-T2, R-T3 | tenant context: resolution is server-side and fails closed ignores a tenantId claim for a workspace the user does not belong to | Authorization | P0 | Passed | tenantContext.p0.test.js |
| CU-0164 | TENANT | R-T1 | Tenant foundation: Tenant 1 exists after setup with the fixed id | Regression | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0165 | TENANT | R-T1 | Tenant foundation: Tenant 1 rejects a duplicate slug | Negative | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0166 | TENANT | R-T1 | Tenant foundation: ownership coverage every model is either global or carries a NOT NULL tenantId referencing Tenant | Negative | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0167 | TENANT | R-T1 | Tenant foundation: ownership coverage global models do not carry a tenantId | Negative | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0168 | TENANT | R-T1 | Tenant foundation: ownership coverage the database has tenantId on every tenant-owned table | Regression | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0169 | TENANT | R-T1 | Tenant foundation: rows belong to Tenant 1 until tenant resolution lands assigns Tenant 1 to rows created without an explicit tenant | Regression | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0170 | TENANT | R-T1 | Tenant foundation: rows belong to Tenant 1 until tenant resolution lands refuses a tenantId that does not exist (foreign key) | Negative | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0171 | TENANT | R-T1 | Tenant foundation: rows belong to Tenant 1 until tenant resolution lands keeps existing orders and settings queryable with the new column | Regression | P0 | Passed | tenantFoundation.p0.test.js |
| CU-0172 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: products (read) listing, search and fuzzy search never cross workspaces | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0173 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: products (read) another workspace's product is 404 by id, with or without a token | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0174 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: products (read) popular lists and a tenant's price breaks are not exposed across workspaces | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0175 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: products (write) A's admin cannot update or delete B's product | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0176 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: products (write) a product cannot be created under another workspace's category or subcategory | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0177 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: products (write) a product moved by an update cannot be pointed at another workspace taxonomy | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0178 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: products (write) created products belong to the creator workspace even if the body names another | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0179 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: price breaks, stock, HSN A's admin cannot set price breaks, stock or HSN on B's product | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0180 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: price breaks, stock, HSN own stock, price breaks and HSN are stamped with the workspace and listed only there | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0181 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: price breaks, stock, HSN out-of-stock view shows only the own workspace | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0182 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: bulk import matches categories only inside the importing workspace and stamps imported rows | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0183 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: admin directory and audit log user and customer search list only members of the admin workspace | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0184 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: admin directory and audit log a customer of another workspace is 404 in detail and cannot have their role changed | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0185 | CATALOGUE/ADMIN | R-T1, R-C1, R-C6 | tenant isolation: admin directory and audit log audit log and dashboard summary are per workspace | Tenant Isolation | P0 | Passed | tenantIsolation.catalogue.p0.test.js |
| CU-0186 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories each workspace lists only its own categories | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0187 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories a customer of A cannot read B's category by id | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0188 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories A can read its own category by id with its subcategories | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0189 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories A's admin cannot update B's category | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0190 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories A's admin cannot delete B's category | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0191 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories A's admin cannot add a subcategory under B's category | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0192 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories a category created by A belongs to A and is invisible to B | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0193 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories a body-supplied tenantId is ignored on create | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0194 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories a customer cannot use admin routes in their own workspace | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0195 | CATALOGUE | R-T1, R-C1 | tenant isolation: categories guests see the default workspace only, never another tenant | Tenant Isolation | P0 | Passed | tenantIsolation.categories.p0.test.js |
| CU-0196 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: placing orders orders belong to the buyer workspace, with every child row stamped | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0197 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: placing orders a customer cannot order another workspace's product (guessed id) | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0198 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: placing orders a body-supplied tenantId is ignored | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0199 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: placing orders stock movements stay in the product's workspace | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0200 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: reading and acting on orders another workspace's order is 404 for customers and for admins | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0201 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: reading and acting on orders admin and customer order lists contain only their workspace | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0202 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: reading and acting on orders A's admin cannot change B's order status, refund it, or bulk update it | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0203 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: reading and acting on orders customers of another workspace cannot pay, cancel, edit or reschedule an order they can't see | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0204 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: reading and acting on orders analytics and charges preview use only the own workspace | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0205 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: invoices, messages, quotations another workspace's invoice, credit note and PDF are 404 | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0206 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: invoices, messages, quotations order messages cannot be read or posted across workspaces | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0207 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: invoices, messages, quotations quotations on another workspace's custom item cannot be listed or created | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0208 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: cart, wishlist, addresses, reviews, attachments a cart cannot hold another workspace's product | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0209 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: cart, wishlist, addresses, reviews, attachments a wishlist cannot hold another workspace's product | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0210 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: cart, wishlist, addresses, reviews, attachments saved addresses are stamped and listed per workspace | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0211 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: cart, wishlist, addresses, reviews, attachments a customer cannot review another workspace's product | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0212 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: cart, wishlist, addresses, reviews, attachments an attachment link is not issued across workspaces | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0213 | ORDERS/CART/INVOICES | R-T1, R-N2, R-Q2 | tenant isolation: two customers of one workspace stay separate a second customer of the same workspace cannot see the first customer order | Tenant Isolation | P0 | Passed | tenantIsolation.orders.p0.test.js |
| CU-0214 | TENANT/DATA | R-T1, R-F1 | per-tenant uniqueness: slugs two tenants can use the same category, subcategory and product slug | Integration | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0215 | TENANT/DATA | R-T1, R-F1 | per-tenant uniqueness: slugs the same tenant still cannot reuse a slug | Integration | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0216 | TENANT/DATA | R-T1, R-F1 | per-tenant uniqueness: slugs creating a same-named category in two workspaces through the API works for both | Integration | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0217 | TENANT/DATA | R-T1, R-F1 | per-tenant settings each tenant has its own value and defaults do not leak between them | Integration | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0218 | TENANT/DATA | R-T1, R-F1 | per-tenant settings an admin's settings screen shows only their own workspace | Integration | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0219 | TENANT/DATA | R-T1, R-F1 | per-tenant settings public settings show the visiting customer their own workspace | Integration | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0220 | TENANT/DATA | R-T1, R-F1 | per-tenant invoice numbering each tenant runs its own gap-free sequence from 1 | Integration | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0221 | TENANT/DATA | R-T1, R-F1 | per-tenant invoice numbering concurrent allocation within one tenant never repeats or skips | Concurrency | P0 | Passed | tenantUniqueness.p0.test.js |
| CU-0222 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/accountController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0223 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/addressController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0224 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/adminController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0225 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/aiController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0226 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/attachmentController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0227 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/attributeController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0228 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/authController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0229 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/cartController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0230 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/categoryController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0231 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/circumlyController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0232 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/customerPriceController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0233 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/customerProfileController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0234 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/hsnController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0235 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/invoiceController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0236 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/orderController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0237 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/orderMessageController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0238 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/paymentWebhookController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0239 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/platformController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0240 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/priceTierController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0241 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/productController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0242 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/productImportController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0243 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/pushController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0244 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/quotationController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0245 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/reviewController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0246 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/settingsController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0247 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/stockController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0248 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/supplierController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0249 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/uploadController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0250 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/wishlistController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0251 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant controllers/workspaceController.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0252 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/attributes.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0253 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/auditLog.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0254 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/charges.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0255 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/devanagari.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0256 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/entitlements.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0257 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/fileSignature.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0258 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/gst.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0259 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/industryTemplates.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0260 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/invoicePdf.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0261 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/logger.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0262 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/ollama.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0263 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/orderNotifications.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0264 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/orderState.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0265 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/otp.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0266 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/permissions.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0267 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/phoneValidation.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0268 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/plans.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0269 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/platform.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0270 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/priceTiers.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0271 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/pricing.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0272 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/profileFields.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0273 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/push.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0274 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/secrets.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0275 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/sendEmail.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0276 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/settings.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0277 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/slug.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0278 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/stock.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0279 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/tenantSchemaCheck.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0280 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant utils/tenantScope.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0281 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant middleware/authMiddleware.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0282 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant middleware/errorMiddleware.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0283 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant middleware/rateLimiter.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0284 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant middleware/tenantContext.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0285 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant middleware/uploadMiddleware.js | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |
| CU-0286 | TENANT/GUARD | R-T1 | every tenant-owned write states its tenant actually scans something (the pattern is not vacuous) | Tenant Isolation | P0 | Passed | tenantWriteGuard.p0.test.js |

## Count by module

- AI: 15
- CATALOGUE: 10
- CATALOGUE/ADMIN: 14
- CATALOGUE/SUPPLIERS/CUSTOMERS: 19
- CONCURRENCY: 8
- I18N: 5
- I18N/CATALOGUE: 6
- ONBOARDING/SUBSCRIPTIONS: 25
- ORDERS: 10
- ORDERS/CART/INVOICES: 18
- PAYMENTS: 22
- PLATFORM: 16
- PRICING: 14
- RBAC: 14
- SECURITY/PERFORMANCE: 2
- TENANT: 8
- TENANT/DATA: 8
- TENANT/GUARD: 65
- TENANT/MEMBERSHIP: 7
