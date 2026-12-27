# Tasks and dependencies

This is the only task list for Phase 3. `TASKS.md` links here. Status words follow Prompt 3B §24.

|Task|Result|Owner|Reviewer|Branch|Depends on|Status|
|---|---|---|---|---|---|---|
|CU-FIN-001|Shared-account and refund fixes|Orchestrator|Security|fix/refund-reconciliation|None|Integrated|
|CU-INF-001|Serverless runtime, jobs, shared limits|Orchestrator|Security|infra/serverless-runtime|None|Integrated|
|CU-CRM-001|CRM engine|Orchestrator|QA|feat/crm-pipeline|None|Integrated|
|CU-ARC-001|Staff permissions, module contract, page registry|Orchestrator|Security|refactor/feature-modules|CU-CRM-001|Integrated|
|CU-BIL-001|Trial, annual terms, proration, seats|Orchestrator|QA and Security|feat/subscription-engine|CU-ARC-001|Integrated|
|CU-MKT-001|Catalog detail, import, comparison, filters|Marketplace|QA|feat/product-catalog|CU-ARC-001|Integrated|
|CU-ADM-001|Staff, accounts, approvals, support, flags|Super Admin|Security|feat/admin-console|CU-ARC-001|Integrated|
|CU-ENG-001|Events, segments, journeys, analytics|Engagement|QA|feat/engagement-engine|CU-ARC-001|Integrated|
|CU-UI-001|Workspace shell and CRM pages|Interface|QA|feat/workspace-shell|CU-CRM-001|Integrated|
|CU-JRN-001|Personas, journeys, blueprints, gaps|Journeys|Orchestrator|docs/user-journeys|None|Integrated|
|CU-BIL-002|Membership page and website prices|Interface|QA|feat/workspace-completion|CU-BIL-001, CU-UI-001|Integrated|
|CU-PRC-001|RFQ edit and cancel, rejection, order status, matching|Marketplace|QA|feat/procurement|CU-MKT-001|Integrated|
|CU-COM-001|Inbox, unread state, attachments, preferences|Marketplace|Security|feat/procurement|CU-UI-001|Integrated|
|CU-ADS-001|Advertising center|Advertising|QA|feat/advertising-center|CU-ADM-001|Integrated|
|CU-STO-001|Storage adapter and private files|Marketplace|Security|feat/procurement|CU-MKT-001|Integrated|
|CU-WEB-001|Mobile start-up of the home page|Interface|QA|perf/mobile-home|None|Integrated|
|CU-DOC-001|Architecture, deployment and strategy documents|Documentation|Orchestrator|docs/architecture-phase-3|CU-ENG-001|Integrated|
|CU-DOC-002|Draft policies and pilot kit|Documentation|Owner and counsel|docs/pilot-kit|None|Integrated|
|CU-ADM-002|Lost authenticator, suspension, moderation review, export, closure|Super Admin|Security|feat/account-recovery|CU-ADM-001|Integrated|
|CU-UI-002|Onboarding, notices, visitor and session gaps|Interface|QA|feat/workspace-completion|CU-UI-001|Integrated|
|CU-GAP-001|Backend gaps from the journey audit|Orchestrator|Security|fix/journey-gaps|CU-JRN-001|Integrated|
|CU-PRF-001|Row policy and search speed|Orchestrator|QA|perf/policies-and-search|CU-MKT-001|Integrated|
|CU-SEC-002|Fix the 16 security findings, second review of procurement, inbox and files|Security|Orchestrator|fix/security-findings|CU-SEC-001|Integrated|
|CU-UI-003|One Requests page and one Orders page, exact notice targets, product details, evidence upload|Orchestrator|QA|feat/trade-placement|CU-PRC-001, CU-UI-002|Integrated|
|CU-CRM-002|Delete contacts, change and delete tasks|Orchestrator|QA|feat/crm-erasure|CU-CRM-001|Integrated|
|CU-QA-001|Independent test of the 16 journeys|QA|Orchestrator|test/independent-qa|All features|Integrated, last retest pending|
|CU-SEC-001|Independent security review|Security|Orchestrator|review/security|All features|Integrated|
|CU-HST-001|Hosted preview and smoke tests|DevOps|Security|release/preview|Owner approval|Blocked|

```mermaid
flowchart LR
 ARC[Module contract] --> MKT[Catalog] --> PRC[Procurement]
 ARC --> ADM[Admin] --> ADS[Advertising]
 ARC --> ENG[Engagement]
 ARC --> BIL[Billing engine]
 CRM[CRM engine] --> UI[Workspace shell] --> COM[Inbox]
 UI --> MEM[Membership page]
 BIL --> MEM
 MKT --> STO[File storage]
 PRC & ADS & ENG & COM & MEM & STO --> QA[QA and security] --> REL[Release review]
 OWN{{Owner approval}} --> HST[Hosted preview] --> REL
```
