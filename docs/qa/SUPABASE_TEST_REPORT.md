# Supabase test report

**No Growth test ran on Supabase.** The owner has not approved a target. The existing project belongs to the legacy application, so it got a read-only audit and nothing else. The checks below ran on a private PostgreSQL 17 on this computer, set up like a hosted connection: TLS, passwords and five restricted roles.

|Check|Local result|Proof|Still needed on Supabase|
|---|---|---|---|
|Transaction pooling|Passed. No session state is kept between transactions|`runtime-check.js`, `hosted-drill.sh`|Run through the real pooler on port 6543|
|Connection reuse between tenants|Passed. 120 mixed requests over two processes, no mixed data|`hosted-scenario.js`|Repeat|
|Row security for each company|Passed|`isolation.sql`, every scenario|Repeat `isolation.sql`|
|Roles and column rights|Passed|`auth-db-check.sql`, `console-scenario.js`|Check that Supabase roles `anon` and `authenticated` cannot use the `growth` schema|
|Separation from another application|Design only. Growth writes to its own schema|[Isolation](../database/DATABASE_ISOLATION.md)|Compare the `public` schema before and after a migration|
|Migrations, run twice|Passed|`restore-drill.sh`, `provider-drill.sh`|Run with a role that is not a superuser|
|Jobs at the same time|Passed. One of three overlapping runs did each cleanup|`hosted-scenario.js`|Supabase Cron, after approval|
|Backup and restore|Passed, with a failed restore that rolled back|`restore-drill.sh`|One restore into an empty project|
|Private files|See CU-STO-001 in [the task list](../agent-team/TASK_DEPENDENCIES.md)||Private bucket and signed address|
|Realtime|Not used|Decision 28|None|
