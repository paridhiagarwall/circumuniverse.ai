#!/usr/bin/env bash
# Start only a new private sandbox, never an existing database.
set -euo pipefail
cd "$(dirname "$0")/.."
for tool in node initdb pg_ctl psql createdb openssl; do
  command -v "$tool" >/dev/null || { echo "Missing $tool"; exit 1; }
done
umask 077
export NODE_ENV=development PGDATABASE=growth PGUSER="$(whoami)" HOST=127.0.0.1
unset PGSERVICE PGOPTIONS PGPORT PGPASSWORD PGSSLMODE
NODE_ENV=production node_modules/.bin/vite build growth
PGHOST=$(mktemp -d /tmp/circum.XXXXXXXX)
export PGHOST
initdb -D "$PGHOST/db" -A trust >/dev/null
pg_ctl -D "$PGHOST/db" -o "-k $PGHOST -h ''" -l "$PGHOST/database.log" start
cleanup(){
 for task_pid in ${worker_pid:-} ${jobs_pid:-}; do kill "$task_pid" 2>/dev/null || true; wait "$task_pid" 2>/dev/null || true; done
 pg_ctl -D "$PGHOST/db" stop -m fast
}
trap cleanup EXIT
createdb growth
psql -X -v ON_ERROR_STOP=1 -f backend/growth/migrate.sql
mkdir -m 700 "$PGHOST/mail" "$PGHOST/factors"
export GROWTH_DEMO_FACTORS="$PGHOST/factors/accounts.json"
export GROWTH_MAILBOX="$PGHOST/mail"
openssl rand -hex 32 > "$PGHOST/mfa"
export GROWTH_MFA_SECRET="$(cat "$PGHOST/mfa")"
openssl rand -hex 16 > "$PGHOST/pass"
DEMO_PASSWORD="$(cat "$PGHOST/pass")" node backend/growth/seed.js
printf 'Local demo at http://127.0.0.1:%s\nPrivate demo password file %s/pass\nStop with Ctrl+C. Data stays in %s.\n' "${PORT:-4317}" "$PGHOST" "$PGHOST"
PGUSER=growth_delivery node backend/growth/outbox-worker.js --watch &
worker_pid=$!
node backend/growth/jobs.js --watch > "$PGHOST/jobs.log" 2>&1 &
jobs_pid=$!
PGUSER=growth_runtime node backend/growth/server.js
