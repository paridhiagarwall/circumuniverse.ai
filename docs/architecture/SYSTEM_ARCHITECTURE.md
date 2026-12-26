# SYSTEM ARCHITECTURE

The browser loads the Vite bundle from Express, which also handles /v1 on the same origin. One PostgreSQL pool serves one application process. Static pages, commands and reads share a deployment boundary. No legacy controllers, sessions, workers, tenant IDs or credentials are imported. Start with [the local guide](../deployment/DEMO.md).

Public GET /v1/state returns catalog results. Signed-in reads use a repeatable snapshot. Writes validate a role, lock organization state, update domain rows and record events within one transaction. Authorization denials are recorded separately after rollback. A failed response after commit can mean an ambiguous result. Read current state before retrying. No general request replay ledger exists.
