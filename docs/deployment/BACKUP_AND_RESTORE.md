# Growth backup and recovery

Use the [Compose environment and dc helper](DEPLOYMENT_GUIDE.md) for the intended synthetic project. Keep daily copies while active and take one before every update. Retain at least seven successful daily copies on encrypted storage outside the checkout. Protect the environment file separately. Archives contain password hashes, session state, reset records and encrypted pending delivery jobs. Protect the matching encryption secret separately. Replaying a restored outbox may deliver expired or superseded tokens; their validity is checked at redemption. Exclude mailbox files from evidence. The legacy backup workflow does not cover Growth.

## Capture a consistent copy

Pause writes on the target fixture for comparable counts. Record project, source revision including local changes, PostgreSQL version, image ID and time. Use the database owner so RLS cannot silently limit the backup. Set BACKUP_DIR to an existing private encrypted directory.

```sh
umask 077
backup=$(mktemp "${BACKUP_DIR:?}/growth.dump.XXXXXXXX") &&
dc exec -T db pg_dump -Fc -d growth > "$backup" &&
dc exec -T db pg_restore --list < "$backup" > /dev/null &&
shasum -a 256 "$backup" > "$backup.sha256" &&
printf '%s\n' "$backup"
```

Require the entire chain to succeed. Keep the checksum trusted separately. Record counts for members, organizations and orders, a known synthetic record, and the schema, owner, grants and policy inventory. Listing the archive alone cannot prove recovery.

## Restore into a fresh Compose project

Use a trusted archive, matching checkout, original environment and recorded app image on an isolated runner. Set backup to the original absolute path and previous to the saved image ID from [rollback](ROLLBACK_PLAN.md). The subshell leaves the source project selected in the parent. Record the new project name. No host port is needed.

A database dump excludes cluster roles. The new database already has owner growth. Create growth_runtime, growth_auth, growth_delivery, growth_payments and growth_worker before restoring ownership and grants. Skip provisioning, migrations and seed on the empty target.

```sh
(
  set -e
  export COMPOSE_PROJECT_NAME="growth-recovery-$(openssl rand -hex 8)"
  printf 'Recovery project %s\n' "$COMPOSE_PROJECT_NAME"
  shasum -a 256 -c "$backup.sha256"
  docker tag "${previous:?}" "${COMPOSE_PROJECT_NAME}-app"
  dc up -d --wait db
  dc exec -T -e GROWTH_RUNTIME_PASSWORD -e GROWTH_DELIVERY_PASSWORD -e GROWTH_AUTH_PASSWORD -e GROWTH_PAYMENTS_PASSWORD -e GROWTH_WORKER_PASSWORD db psql -X -v ON_ERROR_STOP=1 <<'SQL'
\getenv runtime_password GROWTH_RUNTIME_PASSWORD
\getenv delivery_password GROWTH_DELIVERY_PASSWORD
\getenv auth_password GROWTH_AUTH_PASSWORD
\getenv payments_password GROWTH_PAYMENTS_PASSWORD
\getenv worker_password GROWTH_WORKER_PASSWORD
CREATE ROLE growth_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD :'worker_password';
CREATE ROLE growth_payments LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD :'payments_password';
CREATE ROLE growth_auth LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD :'auth_password';
CREATE ROLE growth_delivery LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD :'delivery_password';
CREATE ROLE growth_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD :'runtime_password';
SQL
  dc exec -T db pg_restore --exit-on-error --single-transaction -d growth < "$backup"
  dc exec -T db psql -X -v ON_ERROR_STOP=1 -c 'SELECT (SELECT count(*) FROM growth.members), (SELECT count(*) FROM growth.organizations), (SELECT count(*) FROM growth.orders)'
  dc run -d --no-deps --name "${COMPOSE_PROJECT_NAME}-probe" app
)
```

In a separate shell load the same helper and credentials with the **recovery** project name. Confirm `dc ps --all` and inspect the probe after startup.

```sh
probe="${COMPOSE_PROJECT_NAME:?}-probe"
docker inspect --format '{{.Image}} {{.State.Health.Status}}' "$probe"
docker exec "$probe" node -e 'fetch("http://127.0.0.1:4317/health").then(r=>{if(!r.ok)process.exit(1)})'
```

Require the saved image ID and healthy status. Compare source inventories, sequences and counts before any test writes. On disposable seeded copies run the isolation.sql check from the guide. Verify login, a known record and a cross-tenant denial on a dedicated runner. Stop only the recovery probe with `docker stop "$probe"` after confirming its identity. To test the browser there, require a free 4317 and run `dc up -d --no-build --wait app delivery` in the recovery project. Keep both volumes. On any failure preserve diagnostics and retry in another fresh project.

For native database rehearsal review [the drill and its limitations](RESTORE_DRILL.md) alongside [the current script](../../growth/restore-drill.sh). Require evidence for the actual migration set, injected failure, atomic rollback, successful retry and shutdown. Record elapsed recovery time and snapshot age. Database-only evidence leaves application recovery and cutover open.

Authentication state now includes independently generated encrypted factors and hashed recovery codes. A backup needs the matching encryption key and all five restricted cluster roles. Restore must not silently re-enable an old MFA factor or previously consumed recovery code for public users. Keep restored environments isolated and revoke restored sessions before an approved cutover. The plaintext demo factor file is a local fixture, not a production recovery mechanism. The auth-upgrade drill checks the first-application revocation behavior and repeatable grants.
