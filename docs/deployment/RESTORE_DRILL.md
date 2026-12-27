# Growth local recovery drill

**Passed locally with PostgreSQL 17.11.** The first restricted attempts could not initialize shared memory. A permitted rerun passed checksum, injected rollback, clean restore, runtime grant, sequence and snapshot checks. This does not validate production backups.

## Reproduce

From the checkout root on a Mac with Homebrew PostgreSQL 17 and permission for local PostgreSQL shared memory, run `bash growth/restore-drill.sh`. No running service or credentials are needed. The script clears inherited PostgreSQL settings, disables TCP and uses a unique private Unix socket directory under /private/tmp. It checks the server data directory before creating databases. It stops its own cluster on exit and retains the private directory for inspection. Leave the demo running.

The drill now applies backend/growth/migrate.sql including migrations 001 through 010.

## Acceptance evidence

Require exit zero including shutdown. Record the printed version, migration hash, archive hash and evidence directory with the run date.

1. A synthetic supplier, buyer, member, listing and lead in original must yield one linked catalog result. Check checksum and toc for the custom archive.
2. In recovered, an event trigger rejects CREATE INDEX during single-transaction restore. Require the injected exception in rollback.log and confirmation that the entire growth schema is absent. Any other failure stops the drill.
3. After disabling the trigger, retry the same archive without reseeding. The before, after and unchanged files must match byte for byte. A trial organization must receive ID 3 and leave only two organizations after rollback. PostgreSQL sequence increments survive rollback.
4. Require the PASS line and successful shutdown. Inspect server.log on failure. Reruns always use a fresh cluster.

This checks database recovery only. Owner and ACL restoration, application login, operational cutover and production rollback remain unverified. See [backup procedures](BACKUP_AND_RESTORE.md) for the separate Compose workflow.

Run bash growth/auth-upgrade-drill.sh with PostgreSQL 17 tools on PATH to verify the shared-key-era upgrade. It creates a private local cluster, checks first-application privileged-session revocation, and replays the migration chain to confirm replacement sessions and restricted grants remain intact. This drill passed locally.
