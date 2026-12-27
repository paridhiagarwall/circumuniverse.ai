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

Run `bash growth/verify.sh` for the full regression. The regression covers build, lint, SQL policies, readiness, unit, API flow, accessibility and website, authentication upgrade, restore, hosted runtime, MFA, browser journey, payment provider and each scenario test.
