#!/usr/bin/env bash
# Runs the Vercel entry as two separate processes against a private database that
# requires TLS, passwords and restricted roles. Nothing leaves this computer.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
unset PGSERVICE PGOPTIONS PGPASSWORD PGSSLMODE DATABASE_URL
dir=$(mktemp -d /tmp/growth-hosted.XXXXXXXX)
export PGPORT=55441 PGDATABASE=growth PGUSER=bootstrap PGHOST="$dir"
cleanup() {
  for task_pid in ${one:-} ${two:-}; do kill "$task_pid" 2>/dev/null || true; wait "$task_pid" 2>/dev/null || true; done
  if [[ -f "$dir/data/postmaster.pid" ]]; then pg_ctl -D "$dir/data" -m fast -w stop > /dev/null; fi
  rm -rf -- "${dir:?}"
}
trap cleanup EXIT
initdb -D "$dir/data" -U bootstrap --auth-local=trust --auth-host=reject --locale=C -E UTF8 > /dev/null
openssl req -newkey rsa:2048 -nodes -x509 -days 1 -subj /CN=localhost -addext subjectAltName=DNS:localhost -keyout "$dir/data/server.key" -out "$dir/data/server.crt" 2> /dev/null
printf 'local all bootstrap,hosted_owner trust\nhostssl all all 127.0.0.1/32 scram-sha-256\nhostssl all all ::1/128 scram-sha-256\n' > "$dir/data/pg_hba.conf"
pg_ctl -D "$dir/data" -l "$dir/server.log" -o "-h localhost -k $dir -p $PGPORT -c ssl=on" -w start > /dev/null
createdb growth
for name in RUNTIME AUTH DELIVERY PAYMENTS WORKER; do export "GROWTH_${name}_PASSWORD=$(openssl rand -hex 24)"; done
# A hosted migration role can create roles but is not a superuser. The second run proves that a repeat works too.
psql -Xq -v ON_ERROR_STOP=1 -c 'create role hosted_owner login createrole createdb bypassrls' -c 'grant create on database growth to hosted_owner'
for run in 1 2; do
  PGUSER=hosted_owner psql -Xq -v ON_ERROR_STOP=1 -f backend/growth/provision.sql > "$dir/provision.log" 2>&1 || { grep ERROR -A3 "$dir/provision.log"; exit 1; }
done
DEMO_PASSWORD=$(openssl rand -hex 24) GROWTH_MFA_SECRET=$(openssl rand -hex 32) GROWTH_CRON_SECRET=$(openssl rand -hex 32)
export DEMO_PASSWORD GROWTH_MFA_SECRET GROWTH_CRON_SECRET GROWTH_DEMO_FACTORS="$dir/factors.json"
NODE_ENV=test node backend/growth/seed.js
GROWTH_DB_CA=$(cat "$dir/data/server.crt")
hosted() { env -u PGUSER -u GROWTH_DEMO_FACTORS -u DEMO_PASSWORD NODE_ENV=production VERCEL=1 VERCEL_ENV=preview GROWTH_STAGE=preview PGHOST=localhost \
  GROWTH_DB_CA="$GROWTH_DB_CA" GROWTH_HOST=preview.example.test GROWTH_EMAIL_MODE=smtp_test PORT="$1" node backend/growth/hosted-instance.js; }
hosted 4341 > "$dir/one.log" 2>&1 & one=$!
hosted 4342 > "$dir/two.log" 2>&1 & two=$!
NODE_ENV=test GROWTH_INSTANCES=4341,4342 node --test backend/growth/hosted-scenario.js || { cat "$dir/one.log"; exit 1; }
echo 'PASS hosted entry, shared limits, connection reuse and jobs'
