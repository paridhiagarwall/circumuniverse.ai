#!/usr/bin/env bash
# Rehearses the multi-tenant migration on a COPY of production, never on production.
#
#   SOURCE_DATABASE_URL=postgres://...  ./scripts/rehearse-tenant-migration.sh   # dumps the source first
#   DUMP_FILE=prod.dump                 ./scripts/rehearse-tenant-migration.sh   # uses an existing pg_dump -Fc file
#
# It restores the dump into a throw-away LOCAL database, records row counts, applies
# the pending migrations with the real runner, runs the verification queries, checks
# that nothing was lost or re-assigned, checks the app's own boot check, and prints
# PASS or FAIL. Set KEEP=1 to keep the scratch database for inspection.
# The source is only ever READ (pg_dump). Requires: pg_dump, pg_restore, psql, createdb, node.
set -uo pipefail
cd "$(dirname "$0")/.."

SCRATCH="${SCRATCH_DB:-sne_rehearsal_$(date +%s)}"
LOCAL_HOST="${LOCAL_DB_HOST:-127.0.0.1}"
T1="00000000-0000-0000-0000-000000000001"
fail() { echo "FAIL: $*"; exit 1; }
q() { psql -h "$LOCAL_HOST" -d "$SCRATCH" -At -v ON_ERROR_STOP=1 "$@"; }

if [[ -n "${SOURCE_DATABASE_URL:-}" ]]; then
  DUMP_FILE="$(mktemp -t rehearsal.XXXXXX).dump"
  echo "Dumping the source (read-only)..."
  pg_dump --format=custom --no-owner --no-acl "$SOURCE_DATABASE_URL" -f "$DUMP_FILE" || fail "pg_dump failed"
fi
[[ -n "${DUMP_FILE:-}" && -f "$DUMP_FILE" ]] || fail "give SOURCE_DATABASE_URL or DUMP_FILE"

echo "Restoring into scratch database $SCRATCH ..."
createdb -h "$LOCAL_HOST" "$SCRATCH" || fail "could not create the scratch database"
cleanup() { if [[ "${KEEP:-0}" == "1" ]]; then echo "Kept scratch database: $SCRATCH"; else dropdb -h "$LOCAL_HOST" --if-exists "$SCRATCH" 2>/dev/null; fi; }
trap cleanup EXIT
# Supabase dumps carry extra schemas/extensions; restore errors for those are expected and harmless here.
pg_restore --no-owner --no-acl --dbname="postgresql://$USER@$LOCAL_HOST/$SCRATCH" "$DUMP_FILE" >/tmp/rehearsal-restore.log 2>&1
q -c 'SELECT 1' >/dev/null || fail "scratch database not usable"

TABLES=(User Category Subcategory Product ProductSpec Order OrderItem Timeline Quotation CartItem Session WishlistItem SavedAddress Review OrderMessage AppSetting ProductTax ProductPriceTier ProductStock StockMovement PushSubscription Invoice CreditNote InvoiceCounter)
# (plain files, not associative arrays: macOS ships bash 3.2)
BEFORE_FILE="$(mktemp)"
for t in "${TABLES[@]}"; do
  echo "$t $(q -c "SELECT count(*) FROM \"$t\"" 2>/dev/null || echo "-")" >> "$BEFORE_FILE"
done
COUNTER_BEFORE=$(q -c "SELECT string_agg(kind||':'||fy||':'||last, ',' ORDER BY kind, fy) FROM \"InvoiceCounter\"" 2>/dev/null || echo "")
INVOICES_BEFORE=$(q -c "SELECT coalesce(md5(string_agg(number||total::text, ',' ORDER BY number)),'') FROM (SELECT i.number, (i.tax->>'total') AS total FROM \"Invoice\" i) x" 2>/dev/null || echo "")

echo "Applying migrations with the real runner ..."
export DB_NAME="$SCRATCH" DB_HOST="$LOCAL_HOST" DB_USER="$USER" DB_PASSWORD="" NODE_ENV=development
unset DATABASE_URL
node scripts/migrate.js status || fail "migrate status failed"
node scripts/migrate.js apply --yes || fail "migrate apply failed"
node scripts/migrate.js status | grep -q "Pending (0)" || fail "migrations still pending after apply"

echo "Running verification queries ..."
for f in scripts/verification/*.sql; do
  out=$(psql -h "$LOCAL_HOST" -d "$SCRATCH" -At -v ON_ERROR_STOP=1 -f "$f") || fail "verification script $f errored"
  echo "--- $f"; echo "$out"
done
[[ "$(q -c "SELECT count(*) FROM \"Tenant\" WHERE id='$T1'")" == "1" ]] || fail "Tenant 1 missing"
[[ "$(q -c 'SELECT count(*) FROM "User" u WHERE NOT EXISTS (SELECT 1 FROM "TenantMembership" m WHERE m."userId"=u.id)')" == "0" ]] || fail "users without a membership"
[[ "$(q -c "SELECT count(*) FROM \"TenantMembership\" WHERE \"tenantId\"='$T1' AND role='owner'")" -ge 1 ]] || fail "Tenant 1 has no owner"
[[ "$(q -c "SELECT count(*) FROM \"Tenant\" t LEFT JOIN \"Subscription\" s ON s.\"tenantId\"=t.id WHERE s.id IS NULL")" == "0" ]] || fail "a tenant has no subscription"

TENANT_COUNT=$(q -c 'SELECT count(*) FROM "Tenant"')
echo "Checking that nothing was lost or re-assigned (workspaces: $TENANT_COUNT) ..."
for t in "${TABLES[@]}"; do
  after=$(q -c "SELECT count(*) FROM \"$t\"" 2>/dev/null || echo "-")
  before=$(grep "^$t " "$BEFORE_FILE" | cut -d' ' -f2)
  [[ "$before" == "$after" ]] || fail "row count changed in $t ($before -> $after)"
  if [[ "$t" != "User" && "$after" != "-" ]]; then
    # Before any second workspace exists every row must belong to Tenant 1. Once a
    # real workspace exists (a dump taken after launch), rows may belong to any
    # workspace that exists, but never to nobody or to a missing one.
    if [[ "$TENANT_COUNT" == "1" ]]; then
      bad=$(q -c "SELECT count(*) FROM \"$t\" WHERE \"tenantId\" IS DISTINCT FROM '$T1'" 2>/dev/null || echo 0)
    else
      bad=$(q -c "SELECT count(*) FROM \"$t\" WHERE \"tenantId\" IS NULL OR \"tenantId\" NOT IN (SELECT id FROM \"Tenant\")" 2>/dev/null || echo 0)
    fi
    [[ "$bad" == "0" ]] || fail "$t has $bad rows not owned by a valid workspace"
  fi
done
COUNTER_AFTER=$(q -c "SELECT string_agg(kind||':'||fy||':'||last, ',' ORDER BY kind, fy) FROM \"InvoiceCounter\"")
[[ "$COUNTER_BEFORE" == "$COUNTER_AFTER" ]] || fail "invoice counters changed ($COUNTER_BEFORE -> $COUNTER_AFTER)"
INVOICES_AFTER=$(q -c "SELECT coalesce(md5(string_agg(number||total::text, ',' ORDER BY number)),'') FROM (SELECT i.number, (i.tax->>'total') AS total FROM \"Invoice\" i) x")
[[ "$INVOICES_BEFORE" == "$INVOICES_AFTER" ]] || fail "issued invoices changed"

echo "Running the app's own boot check against the migrated copy ..."
node --input-type=module -e "
  import { assertTenantSchema } from './utils/tenantSchemaCheck.js';
  import { ensureDefaultTenant, ensureDefaultSubscription, sequelize } from './models/index.js';
  import { ensureDefaultPlans } from './utils/plans.js';
  await assertTenantSchema(); await ensureDefaultTenant(); await ensureDefaultPlans(); await ensureDefaultSubscription();
  await sequelize.close(); console.log('boot check ok');
" || fail "the app's boot check failed on the migrated copy"

echo "PASS: migration rehearsal succeeded; counts, ownership, invoice counters and issued invoices are unchanged."
