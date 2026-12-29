# Growth local deployment

Use Bash from the repository root, a clean environment without inherited database settings or legacy secrets, and synthetic data only. Keep development on loopback. No tunnels, shared clusters, staging or production. Use Growth's Compose file only. The root stack belongs to the legacy app.

## Native sandbox

Use a dedicated checkout with Node 24, npm, OpenSSL and PostgreSQL 17 tools on PATH. The build replaces growth/dist, so avoid a checkout serving a demo. Choose an unused port such as 4327. Stop on any error.

```sh
npm ci --ignore-scripts
npm ci --prefix backend/growth --ignore-scripts
PORT=4327 bash growth/local.sh
```

The launcher builds the UI, initializes a private Unix-socket cluster with TCP disabled, creates growth, runs migrate.sql as the local bootstrap user and seeds once. Marketplace queries use growth_runtime. Password, session and factor operations use a separate growth_auth pool with a distinct credential. A separate growth_delivery process writes queued messages to the private mailbox and retries failures. Keep the printed directory private because socket authentication trusts local access. It holds db, database.log, pass, an encryption-key file mfa, mail, and a separate factors/accounts.json demo fixture. Delivery cannot access the factors volume in Compose. In another shell check `curl -fsS http://127.0.0.1:4327/health` and follow the [login checks](OPERATIONS_RUNBOOK.md). Ctrl+C stops this launcher and its cluster. Each launch creates a fresh sandbox. Temporary storage can disappear.

## Compose on a disposable runner

Use a local Docker engine, BuildKit supporting Dockerfile 1.19, Compose v2 with wait support, OpenSSL and curl. The app publishes **127.0.0.1:4317** and the database has no host port. If 4317 is occupied, use a separate runner. A unique project name isolates volumes but cannot resolve port conflicts.

Generate credentials once in a private shell with tracing disabled. Record the project name and file path privately. Keep the file outside the checkout.

```sh
umask 077
export COMPOSE_PROJECT_NAME="growth-$(openssl rand -hex 8)"
export GROWTH_ENV="$HOME/.$COMPOSE_PROJECT_NAME.env"
(
  set -eC
  for key in PGPASSWORD GROWTH_RUNTIME_PASSWORD GROWTH_DELIVERY_PASSWORD GROWTH_AUTH_PASSWORD GROWTH_PAYMENTS_PASSWORD GROWTH_WORKER_PASSWORD GROWTH_MFA_SECRET DEMO_PASSWORD
  do
    value=$(openssl rand -hex 32)
    printf '%s=%s\n' "$key" "$value"
  done > "$GROWTH_ENV"
)
printf '%s\n' "$COMPOSE_PROJECT_NAME" "$GROWTH_ENV"
```

Stop on failure. In subsequent shells export the recorded COMPOSE_PROJECT_NAME and GROWTH_ENV first. Load only your own trusted file.

```sh
set -a
. "$GROWTH_ENV"
set +a
export NODE_ENV=development
dc() { docker compose --env-file "$GROWTH_ENV" -p "${COMPOSE_PROJECT_NAME:?}" -f growth/compose.yaml "$@"; }
dc config --quiet
```

For fresh storage only, follow the [Growth workflow](../../.github/workflows/growth.yml). The UI uses the root lockfile. The app installs production dependencies from backend/growth/package-lock.json. The database mounts backend/growth read-only. Keep the checkout and image at the same revision.

```sh
(
  set -e
  dc build app
  dc up -d --wait db
  dc exec -T -e GROWTH_RUNTIME_PASSWORD -e GROWTH_DELIVERY_PASSWORD -e GROWTH_AUTH_PASSWORD -e GROWTH_PAYMENTS_PASSWORD -e GROWTH_WORKER_PASSWORD db psql -X -v ON_ERROR_STOP=1 -f backend/growth/provision.sql
  dc run --rm -T -e PGUSER=growth -e PGPASSWORD -e DEMO_PASSWORD app node backend/growth/seed.js
  dc exec -T db psql -X -v ON_ERROR_STOP=1 -f backend/growth/isolation.sql
  dc up -d --wait --wait-timeout 90 app delivery
  curl -fsS http://127.0.0.1:4317/health
)
```

provision.sql runs migrate.sql and sets distinct restricted marketplace, authentication, delivery and payment-worker passwords. Applying 001.sql alone omits policies and later schema changes. The bootstrap role growth owns the database and runs seed and isolation checks. The persistent app receives the runtime password as PGPASSWORD. Never substitute the bootstrap login. Review [operations](OPERATIONS_RUNBOOK.md) before testing.

For an unchanged project use `dc stop` and `dc start` only on your own instance. Recheck health. Preserve credentials and volumes. Never reseed on restart. Before changing versions follow [backup](BACKUP_AND_RESTORE.md) and [rollback](ROLLBACK_PLAN.md).

The final app image uses pinned Node 24 on Alpine 3.25, with updated OS packages and no npm or Yarn. CI scans both the source tree and the built image and retains a seven-day JSON report. No image is published by the workflow. The native and Compose environments remain development-only.

Apply upgrades with application writes paused. Migration 010 invalidates old privileged sessions on first application. Existing platform accounts need independent factor enrollment through a reviewed operator process before resuming access. A fresh synthetic seed provisions only the two demo factors into a private fixture file. Re-running seed against existing accounts is unsupported. Never use demo provisioning as public enrollment or a production recovery bypass.

## Provider checkout fixtures

Run `bash growth/provider-drill.sh` with PostgreSQL 17 tools on PATH after building Growth and installing Chromium. It creates fresh private storage, configures `provider_fixture`, starts the app and offline worker, checks checkout/webhook/entitlement boundaries, runs the browser journey, replays migrations and stops its own processes. No provider credentials or external sends are used.

For a fresh Compose provider fixture, generate a private random `RZP_WEBHOOK_SECRET`, set `GROWTH_PAYMENT_MODE=provider_fixture`, provision the database, then run `dc exec -T -e GROWTH_PAYMENT_MODE db psql -X -v ON_ERROR_STOP=1 -f backend/growth/configure-provider.sql` before starting app services. Start the optional worker with `dc --profile provider up -d --wait app delivery payments`. The payment container receives only its payment credential and provider configuration. Its private heartbeat checks liveness after bounded work.

A database with billing history cannot switch modes through this configuration script. Reuse a matching database or create a fresh isolated fixture. Never rewrite payment history to bypass this guard. See [checkout evidence and activation gates](../qa/PROVIDER_CHECKOUT.md).
