# Review register

A review counts as independent when a different agent did it. No person has reviewed this work yet.

|Task|Kind|Reviewer|Result|
|---|---|---|---|
|CU-FIN-001, CU-INF-001, CU-CRM-001, CU-ARC-001, CU-BIL-001|Self-review with full regression|Orchestrator|Passed. Independent review pending|
|CU-MKT-001, CU-ADM-001, CU-ENG-001, CU-UI-001, CU-ADS-001|Review of the merge by the receiver, not a line-by-line review|Orchestrator|Accepted. See the handoff register|
|All server code at 87a1c25|Independent security review|Security agent|16 findings: 5 medium, 11 low. No access to another company's records through the API|
|CU-PRC-001, CU-COM-001, CU-STO-001|Independent security review|Security agent|7 more defects, all fixed|
|CU-SEC-002|Self-review by the security agent, regression by the orchestrator|Orchestrator|Passed. An independent retest is part of CU-QA-001|
|The merged product at 8e33c3c and 360ddf4|Independent functional test|QA agent|27 defects. 20 fixes confirmed|
|Confirmation before access and six later fixes, 1f581ba|Self-review with full regression|Orchestrator|Passed. Independent review pending|
|Sign-up flow and six fixes, fd846ff|Independent functional and security test|Second QA agent|Five of six fixes confirmed. Six new defects, none high|
|Fixes for QA-24 and QA-28 to QA-33|Self-review with regression|Orchestrator|Passed. Independent review pending|
