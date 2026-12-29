#!/usr/bin/env bash
# Start one private stack on the given port, run the commands that follow, then remove it.
# Example: bash growth/stack.sh 4331 'node --test backend/growth/flow.js'
# Several stacks can run together, so suites need no pause for shared request limits.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
port=$1; shift
# Browsers and fetch refuse these ports.
case $port in 5060 | 5061 | 6000 | 6566 | 666[5-9] | 6697) echo "Port $port is blocked in browsers" >&2; exit 1 ;; esac
# A foreign server on this port would answer the tests in place of ours.
if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2> /dev/null; then echo "Port $port is in use" >&2; exit 1; fi
unset PGSERVICE PGOPTIONS PGPASSWORD PGSSLMODE GROWTH_MAIL_CONTAINER DATABASE_URL
PGHOST=$(mktemp -d /tmp/growth-ci.XXXXXXXX)
export PGHOST PGPORT=$((port + 51000)) PGDATABASE=growth PGUSER=bootstrap NODE_ENV=test HOST=127.0.0.1 PORT="$port"
export GROWTH_URL="http://$HOST:$PORT" GROWTH_MAILBOX="$PGHOST/mail" GROWTH_DEMO_FACTORS="$PGHOST/factors/accounts.json" GROWTH_SCREEN_DIR="${GROWTH_SCREEN_DIR:-$PGHOST/screens/}"
mkdir -m 700 "$GROWTH_MAILBOX" "$PGHOST/factors"; mkdir -p "$GROWTH_SCREEN_DIR"
DEMO_PASSWORD=$(openssl rand -hex 24) GROWTH_MFA_SECRET=$(openssl rand -hex 32)
export DEMO_PASSWORD GROWTH_MFA_SECRET
cleanup() {
  for task_pid in ${worker_pid:-} ${jobs_pid:-} ${server_pid:-}; do kill "$task_pid" 2>/dev/null || true; wait "$task_pid" 2>/dev/null || true; done
  if [[ -f "$PGHOST/data/postmaster.pid" ]]; then pg_ctl -D "$PGHOST/data" -m fast -w stop > /dev/null; fi
  rm -rf -- "${PGHOST:?}"
}
trap cleanup EXIT
initdb -D "$PGHOST/data" -U "$PGUSER" --auth-local=trust --auth-host=reject --locale=C -E UTF8 > /dev/null
pg_ctl -D "$PGHOST/data" -l "$PGHOST/server.log" -o "-h '' -k $PGHOST -p $PGPORT" -w start > /dev/null
createdb growth
psql -Xq -v ON_ERROR_STOP=1 -f backend/growth/migrate.sql > "$PGHOST/migrate.log" 2>&1 || { tail -5 "$PGHOST/migrate.log"; exit 1; }
node backend/growth/seed.js
PGUSER=growth_delivery node backend/growth/outbox-worker.js --watch > /dev/null & worker_pid=$!
[[ ${GROWTH_JOBS:-1} == 0 ]] || { node backend/growth/jobs.js --watch > /dev/null & jobs_pid=$!; }
PGUSER=growth_runtime node backend/growth/server.js > "$PGHOST/app.log" 2>&1 & server_pid=$!
curl -fsS --retry 15 --retry-connrefused --retry-delay 1 --max-time 5 "$GROWTH_URL/health" > /dev/null || { cat "$PGHOST/app.log"; exit 1; }
for command in "$@"; do bash -euo pipefail -c "$command" || { status=$?; grep -E '"level":"error"|"ms":[0-9]{4}' "$PGHOST/app.log" | tail -8 || true; exit $status; }; done
