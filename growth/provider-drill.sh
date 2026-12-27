#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
bin=$(pg_config --bindir)
[[ $("$bin/postgres" -V) == "postgres (PostgreSQL) 17."* ]]
unset PGSERVICE PGOPTIONS PGPASSWORD PGSSLMODE GROWTH_PROVIDER_NETWORK
export NODE_ENV=test PGDATABASE=growth PGUSER=provider_bootstrap PGPORT=$((51111 + ${PROVIDER_PORT:-4328}))
PGHOST=$(mktemp -d /tmp/growth-provider.XXXXXXXX)
export PGHOST
PORT=${PROVIDER_PORT:-4328}
export HOST=127.0.0.1 PORT GROWTH_URL=http://127.0.0.1:$PORT GROWTH_PAYMENT_MODE=provider_fixture RZP_ACCOUNT_ID=acc_fixture
export GROWTH_MAILBOX="$PGHOST/mail" GROWTH_DEMO_FACTORS="$PGHOST/factors/accounts.json"
mkdir -m 700 "$GROWTH_MAILBOX" "$PGHOST/factors" "$PGHOST/payments"
export GROWTH_PAYMENT_HEALTH_DIR="$PGHOST/payments"
DEMO_PASSWORD=$(openssl rand -hex 24)
GROWTH_MFA_SECRET=$(openssl rand -hex 32)
RZP_WEBHOOK_SECRET=$(openssl rand -hex 32)
export DEMO_PASSWORD GROWTH_MFA_SECRET RZP_WEBHOOK_SECRET
cleanup() {
 for task_pid in ${server_pid:-} ${payment_pid:-}; do kill "$task_pid" 2>/dev/null || true; wait "$task_pid" 2>/dev/null || true; done
 if [[ -f "$PGHOST/data/postmaster.pid" ]]; then "$bin/pg_ctl" -D "$PGHOST/data" -m fast -w stop; fi
}
trap cleanup EXIT
"$bin/initdb" -D "$PGHOST/data" -U "$PGUSER" --locale=C -E UTF8 --auth-local=trust --auth-host=reject > "$PGHOST/init.log"
"$bin/pg_ctl" -D "$PGHOST/data" -l "$PGHOST/postgres.log" -o "-h '' -k $PGHOST -p $PGPORT" -w start
"$bin/createdb" growth
"$bin/psql" -Xq -v ON_ERROR_STOP=1 -f backend/growth/migrate.sql > "$PGHOST/migration.log" 2>&1
if PGUSER=growth_payments node backend/growth/provider-runner.js > "$PGHOST/rejected-worker.log" 2>&1; then
 echo 'Worker accepted a mismatched database mode' >&2; exit 1
fi
"$bin/psql" -Xq -v ON_ERROR_STOP=1 -f backend/growth/configure-provider.sql
node backend/growth/seed.js
node --test backend/growth/provider-scenario.js
PGUSER=growth_runtime node backend/growth/server.js > "$PGHOST/app.log" 2>&1 &
server_pid=$!
PGUSER=growth_payments node backend/growth/provider-runner.js --watch > "$PGHOST/payments.log" 2>&1 &
payment_pid=$!
curl -fsS --retry 15 --retry-connrefused --retry-delay 1 --max-time 5 "$GROWTH_URL/health"
node --test backend/growth/provider-http.js
test -s "$GROWTH_PAYMENT_HEALTH_DIR/heartbeat"
if [[ ${GROWTH_PROVIDER_BROWSER:-1} == 1 ]]; then node growth/provider-journey.mjs; fi
node --test backend/growth/lifecycle-http.js
if [[ ${GROWTH_PROVIDER_BROWSER:-1} == 1 ]]; then node growth/lifecycle-journey.mjs; fi
"$bin/psql" -Xq -v ON_ERROR_STOP=1 -f backend/growth/migrate.sql > "$PGHOST/replay.log" 2>&1
[[ $("$bin/psql" -XAtqc 'select mode from growth.billing_settings where singleton') == provider_fixture ]]
echo 'PASS provider HTTP, worker, database mode, replay and browser drill'
echo "Private provider evidence $PGHOST"
