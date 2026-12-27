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

The branches build on each other. Because they are already merged locally in this order, one integration pull request from `rebuild/growth` is the simpler choice if separate reviews are not wanted.
