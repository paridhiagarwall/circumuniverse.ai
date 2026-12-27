# Handoff register

The receiver checks each handoff before it is accepted: files exist, commits match, the stated tests pass again, and shared-file requests are resolved.

|ID|From|To|Task|Content|Check by the receiver|State|
|---|---|---|---|---|---|---|
|H-001|Orchestrator|Five specialists|Wave 2|Module contract, reserved migrations, page registry, acceptance criteria|All five accepted it and delivered|Closed|
|H-002|Marketplace|Orchestrator|CU-MKT-001|Seven commits, 919e57f to 27c7363. Catalog detail, import, comparison, saved products, filters|Scenario, browser journey and full regression repeated after the merge: passed. Limit check moved to the plan grants. Import size limit raised. Discover filters go to the interface task|Accepted|
|H-003|Super Admin|Orchestrator|CU-ADM-001|Nine commits, 5a17354 to 7f5ed8a. Staff, approvals, accounts, support, flags, permission matrix|Full regression passed after the merge. The receiver found that one admin could remove the other approvers and then invite alone. Closed with a seven-day rule and a test|Accepted|
|H-004|Journeys|Orchestrator|CU-JRN-001|Nine commits. 51 journeys, 42 screens, 44 diagrams, 46 gaps|The critical gap was reproduced in a new regression test and fixed. Other gaps were assigned to owners|Accepted|
|H-005|Interface|Orchestrator|CU-UI-001|Ten commits, 9f3e529 to 6ad9dff. Workspace shell, CRM pages, dashboard, design system|Accessibility, website and all browser journeys passed after the merge|Accepted|
|H-006|Engagement|Orchestrator|CU-ENG-001|Eight commits, 7254f7d to 54def66. Events, segments, journeys, builder, analytics|Full regression passed after the merge. Two constraints now accept repeated migrations. Body limit raised|Accepted|
|H-007|Orchestrator|Super Admin|CU-ADM-002|Lost authenticator, suspension reason, moderation review, export, closure|Pending|In progress|
|H-008|Orchestrator|Interface|CU-UI-002|Membership, onboarding, notices, visitor gaps|Pending|In progress|
|H-009|Orchestrator|Procurement|CU-PRC-001, CU-COM-001, CU-STO-001|Requests, orders, inbox, files|Pending|In progress|
|H-010|Orchestrator|Security|CU-SEC-001|Independent review of the merged product|Pending|In progress|
