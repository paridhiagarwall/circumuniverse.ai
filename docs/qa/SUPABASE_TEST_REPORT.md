# Supabase test report

On 29 December 2026 the migrations and database checks ran on a separate free Supabase project, `circumuniverse-growth`, in Mumbai with PostgreSQL 17. It holds synthetic data only. The legacy project was not touched.

|Check on Supabase|Result|
|---|---|
|Migrations 001 to 041 with a role that is not a superuser|Passed, and passed again on a repeat|
|Snapshot before and after the first migration|Only the `growth` schema and five roles were added|
|`anon` and `authenticated`|No access to the `growth` schema. Three functions could be run by everyone; `041.sql` closed them|
|`isolation.sql`|Passed|
|`auth-db-check.sql`|Passed in a changed form, see below|
|`growth_runtime` through the pooler on port 6543|Signed in. It could not become `growth_auth`, `growth_payments` or `postgres`|

`auth-db-check.sql` needs a superuser to change the session user, and Supabase gives none. The run used `set role` instead, with a temporary grant that was removed afterwards. One denial, `set local role growth_auth`, cannot be tested that way. The pooler check covers it with a real sign-in.

**Not run on Supabase:** mixed requests between companies, jobs, backup and restore, private files.

The table below is the earlier local drill on a private PostgreSQL 17. Its last column is the original list; the results above replace the parts that they cover.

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
