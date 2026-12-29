# Supabase migration plan and runbook

Nobody has run this against a hosted project. Each step needs the owner's approval for the named project.

## Before

1. The owner names the project and approves a new `growth` schema and five login roles in it.
2. Take a manual backup of the whole project with `pg_dump` in session mode, and restore it into a local database. The Free plan has no backups.
3. Record the list of schemas, tables, roles, extensions and grants. This is the comparison for step 9.
4. Generate a separate random password for each role. Keep them in the Vercel environment only.

## Apply

5. Connect in session mode (port 5432) as the project owner role. Do not use the transaction pooler.
6. Run `backend/growth/provision.sql`, then `backend/growth/migrate.sql`. Each file is its own transaction and is safe to run twice.
7. Do not run `seed.js` on a database that will hold real records. It creates demo accounts. The owner approved synthetic data for the `circumuniverse-growth` preview project only.
8. Set the payment mode with `configure-provider.sql`. Keep `fixture`.

## Check

9. Compare the list from step 3. Only `growth` and the five roles may be new.
10. Run `isolation.sql` and `auth-db-check.sql`. Both roll back what they change.
11. Confirm that `anon`, `authenticated` and `service_role` have no rights on `growth`, and that the Data API does not expose it.
12. Start one preview with synthetic accounts and run the smoke tests.

## Undo

Before real data exists, drop the `growth` schema and its five roles after a check that nothing else depends on them. This is destructive and needs approval. After real data exists, move forward with a new migration or restore the backup into a separate project. Never use `supabase db reset` on a linked project.

## Known differences from local PostgreSQL

- The hosted `postgres` role is not a superuser. It can create roles, and it bypasses row security, so the application must never use it.
- Connections through the pooler need `role.project-ref` as the user name.
- The migration needs no extension. PostgreSQL 17 is assumed. Confirm the version in step 3.
