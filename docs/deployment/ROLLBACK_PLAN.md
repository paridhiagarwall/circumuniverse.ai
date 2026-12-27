# Growth local rollback

Before updating a synthetic instance, record the source revision, any uncommitted changes, both lockfiles, migration files, configuration, credentials location and last successful checks. Preserve the matching build. Take a [verified backup](BACKUP_AND_RESTORE.md). For Compose load the [project helper](DEPLOYMENT_GUIDE.md) and save the running image before rebuilding.

```sh
previous=$(docker inspect --format '{{.Image}}' "$(dc ps -q app)") &&
docker tag "$previous" "growth-local:before-$(openssl rand -hex 8)" &&
printf '%s\n' "$previous"
```

Record the image ID privately. If health, login, tenant boundaries or order behavior regress, suspend writes on the affected instance. Identify the project with `dc ps` before using `dc stop app delivery` on that instance only. Preserve sanitized logs and failed storage. Never displace another demo.

## Select the recovery path

- **Compatible application change only.** Confirm the old build supports the current schema, data, credentials, policies and Compose configuration. Reject a build that requires elevated runtime access. With the original project selected and previous set to the recorded ID, use the default Compose v2 image name below.
- **Changed or uncertain database state.** A failed migration may have committed earlier files. Restore the pre-change snapshot into a separate project with the matching restricted build. Never reverse SQL in place, reseed or remove volumes. Report the snapshot time and changes missing since then. Require approval before switching users or discarding any data.
- **Native sandbox.** Preserve the original private directory. For a fresh synthetic baseline use a separate checkout of the known-good version and unused port with the native launcher. This creates new data. If state must survive, keep the instance isolated pending a verified matching restore. A fresh launch cannot recover prior records.

```sh
# Compatible Compose application change only
(
  set -e
  docker tag "${previous:?}" "${COMPOSE_PROJECT_NAME:?}-app"
  dc up -d --no-build --force-recreate --no-deps --wait app delivery
  test "$(docker inspect --format '{{.Image}}' "$(dc ps -q app)")" = "$previous"
  curl -fsS http://127.0.0.1:4317/health
)
```

Before resuming use, verify [ordinary and privileged login](OPERATIONS_RUNBOOK.md), a known order and tenant denial. Request fresh recovery mail if the container was replaced. A restored snapshot may revive previously invalidated sessions or reset state. Keep it private and resolve stale access before reuse. If any check fails, keep writes paused and retain both copies. Record the decision, elapsed time, data gap and validation results. Production cutover remains blocked.

The outbox migration is additive. Roll back the app and delivery image together only after checking schema and secret compatibility. Keep the mailbox volume. A worker from another revision must not interpret encrypted payloads without matching format and key derivation.
