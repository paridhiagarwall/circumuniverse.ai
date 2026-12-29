# Backup and restore plan

The step-by-step commands are in [BACKUP_AND_RESTORE.md](../deployment/BACKUP_AND_RESTORE.md). This page decides what to keep, how often and how to prove it.

## Facts

- The existing Supabase project is on the Free plan and has no automatic backups. The read-only audit confirmed this.
- `growth/restore-drill.sh` proves a dump, a failed restore that rolls back, and a clean restore with the same rows, rights and sequences. It passes on this computer.
- No hosted restore was tested.

## Plan

|Item|Before any hosted pilot|Commercial launch|
|---|---|---|
|Copy|`pg_dump -Fc --schema=growth` with the owner role, once a day and before each migration|Automatic daily copy of a paid plan, plus the weekly dump below|
|Second copy|Encrypted, outside the hosting provider|Same|
|Keep|7 daily|7 daily, 4 weekly, 12 monthly. Legal advice can change this|
|Largest data loss|24 hours|Decide with the owner. Point-in-time recovery is a paid add-on|
|Longest repair time|4 hours, by hand|Decide with the owner|
|Proof|One restore into an empty project before real data|One restore each quarter, with the row counts written down|

These numbers are proposals. The owner has not approved them.

## What a dump does not hold

- Database roles and passwords. Create the five roles first: `growth_runtime`, `growth_auth`, `growth_delivery`, `growth_payments`, `growth_worker`.
- `GROWTH_MFA_SECRET`. Without it, every authenticator and every queued message is lost. Keep it in a secret store, apart from the dump.
- Files in Supabase Storage, when that adapter is on. Copy the bucket on the same schedule. With the default database adapter, files are inside the dump.

## After a restore

1. Keep the application closed.
2. End all sessions, because the copy can hold sessions that were closed later.
3. Delete queued messages that are older than their token.
4. Compare rows for organizations, orders and settlements with the numbers from the copy.
5. Fetch each open subscription from the provider again. The worker does this for old statuses.
6. Test one sign-in and one cross-company denial, then open the application.
