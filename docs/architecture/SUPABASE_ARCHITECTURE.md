# Growth on Supabase

Status: designed and tested against local PostgreSQL 17. Nothing was created in a hosted project.

## The existing project

A read-only check on 27 December 2026 found that the existing project belongs to the legacy CircumUniverse application. It has 45 tables in `public`, two storage buckets and row security on every table. Growth must not touch any of them.

## Layout

|Part|Choice|Reason|
|---|---|---|
|Data|A separate `growth` schema|No table names overlap with `public`|
|Data API|`growth` is not exposed|Only the Growth server reads the data|
|Roles|`growth_runtime`, `growth_auth`, `growth_delivery`, `growth_payments`, `growth_worker`|Each has only the rights of its job. None can bypass row security|
|Tenant|A session digest set inside each transaction. SQL derives the member, role and organization|A pooled connection cannot carry one tenant into the next request|
|Connections|Transaction pooler on port 6543 for requests, session mode on 5432 for migrations|Functions open many short connections|
|Authentication|The existing Growth sign-in|See below|

The pooler does not support named prepared statements. The server sends none. The user name has the form `role.project-ref`, which `runtime.js` builds.

## Authentication decision

Supabase Auth would add social sign-in and hosted email. Growth already has tested sign-in, MFA with recovery codes, email confirmation, invitations and session revocation, tied to its database roles. A move means migrating passwords, replacing the session model behind every policy, and sharing one user table with the legacy application. Keep the current system. Review the choice when social sign-in becomes a requirement.

## Scheduled jobs

Supabase Cron can call `POST /jobs/run` through `pg_net` with the bearer secret, or call SQL functions directly. Both extensions affect the whole shared project, and their use on the Free plan is not confirmed. The endpoint works with any caller, so the choice can wait.

## Realtime

Notifications and messages use polling when the page is visible. Supabase Realtime would need its own token and a policy for each channel, because Growth does not use Supabase Auth. The pilot does not need delivery in under a minute.

## Open before use

The owner must choose: a `growth` schema in the legacy project, or a separate free project if the account has room. A separate project is safer, since the shared one has no backups.
