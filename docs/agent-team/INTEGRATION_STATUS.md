# Integration status

|Merge into rebuild/growth|Full regression after the merge|
|---|---|
|fix/refund-reconciliation|Passed|
|infra/serverless-runtime|Passed|
|feat/crm-pipeline, refactor/feature-modules|Passed|
|feat/subscription-engine|Passed before the merge on the same tree|
|perf/mobile-home, feat/product-catalog|Passed|
|feat/advertising-center|Unit, API flow, browser journey and scenario passed|
|feat/admin-console|Two suites failed because of shared ports in the test script. Passed after the script gave each suite ten ports|
|feat/workspace-shell, feat/engagement-engine|Passed, 21 suites|
|fix/journey-gaps|Passed for each affected suite|
|perf/policies-and-search|Passed, 12 database and API suites|
|feat/account-recovery|Passed, 23 suites|
|feat/procurement|The account suite failed: new tables were missing from the export. Fixed and passed|
|feat/workspace-completion, review/security|Two browser suites failed because of test timing and wording. Fixed and passed|
|feat/trade-placement|Accessibility failed because of a loading text and a tab limit. The journey used a port that browsers refuse. Both passed after changes|
|feat/crm-erasure|Affected suites passed|
|fix/security-findings|Two browser suites expected the old registration text. All suites passed after the change|
|fix/qa-defects|Two test races fixed, then all suites passed|
|feat/confirm-before-access, test/independent-qa|Registration first returned 500 because of row policies. Fixed. All 30 suites passed|

Run `bash growth/verify.sh` for the full regression. The regression covers build, lint, SQL policies, readiness, unit, API flow, accessibility and website, authentication upgrade, restore, hosted runtime, MFA, browser journey, payment provider and each scenario test.
