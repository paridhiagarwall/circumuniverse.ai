# Agent registry

Claude Code runs subagents in the background, each with its own context. Agents report once, at the end. The orchestrator can message them. This registry lists agents that really ran.

|Role in Prompt 3B|Definition|Ran for|
|---|---|---|
|Master Orchestrator, GitHub and DevOps|The main session|Planning, shared files, merges, migration order|
|Razorpay and Billing (12), Supabase Database (10), Solution Architect (07)|The main session|CU-BIL-001, CU-CRM-001, module contract|
|Marketplace and Procurement (13)|`growth-engineer`|CU-MKT-001|
|Super Admin (19), Authentication (11)|`growth-engineer`|CU-ADM-001|
|Customer Engagement (16), Workflow Automation (17), Product Analytics (18)|`growth-engineer`|CU-ENG-001|
|UI/UX (05), Design System (06), Frontend (08), CRM pages (14)|`growth-interface`|CU-UI-001|
|Customer Journey (04), Business Analyst (03)|`growth-journeys`|CU-JRN-001|
|Market Research (02)|Web research agent|Hosting, payment and tool facts|

Not started yet: Functional QA (20), Automation and Performance QA (21), Cybersecurity (22), Advertising (15), Documentation and Release (24). They need the integrated product.

The new definitions load when a session starts. In the session that created them, the same instructions were given to general agents.
