# Pull request register

No pull request exists for Phase 3 yet, because nothing was pushed. Open these in order after the owner approves the push. Each one targets `rebuild/growth`.

|Order|Branch|Title|Main evidence|Main limit|
|---|---|---|---|---|
|1|fix/refund-reconciliation|Record refunds per payment and ignore other products on the shared account|Provider drill: replay, unrelated events, partial refund, later payment|No Razorpay test key used|
|2|infra/serverless-runtime|Run the API as a function with shared limits and scheduled jobs|Hosted drill: 120 mixed-tenant requests over two instances|No hosted run|
|3|feat/crm-pipeline|Add contacts, deals and tasks|CRM scenario: stage rules, imports, tenant isolation|Pages come with the workspace branch|
|4|refactor/feature-modules|Add staff permissions and module slots|Full regression|Admin commands come next|
|5|feat/subscription-engine|Add trial, annual terms, proration and seats|Subscription scenario and provider drill|Starter, Enterprise and add-on prices need approval|
|6|docs/engineering-workflow|Add the team, workflow and requirement records|Links checked|None|

## Recommended: one integration pull request

The later branches build on each other and are already merged locally. Open one pull request from `rebuild/growth` to `main` after the owner approves the push. Keep the merge commits, so each branch stays readable. Keep `[skip render]` in the merge message, because `main` is connected to a host.

- **Title:** Growth platform: CRM, procurement, billing, admin, engagement and advertising
- **Evidence:** [regression report](../qa/REGRESSION_REPORT.md), [security audit](../security/SECURITY_AUDIT.md), [defect register](../qa/QA_DEFECT_REGISTER.md)
- **Limits:** no hosted run, no provider test key, no review by a person
