#!/bin/bash
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")/.." && pwd)
bin=/opt/homebrew/opt/postgresql@17/bin
[[ -x "$bin/postgres" ]] || bin=$(pg_config --bindir)
[[ $("$bin/postgres" -V) == "postgres (PostgreSQL) 17."* ]]
"$bin/postgres" -V
work=$(mktemp -d /tmp/growth-drill.XXXXXXXX)
echo "Private evidence: $work"
cd "$work"
work=$(pwd -P)
pg() {
  env -i PATH="$bin:/usr/bin:/bin" HOME="$work" LC_ALL=C PGHOST="$work" PGPORT=55437 PGUSER=drill "$@"
}
pg initdb -D data -U drill --locale=C -E UTF8 --auth-local=trust --auth-host=reject > init.log 2> init.err || { cat init.err >&2; exit 1; }
stop_private() {
  if [[ -f data/postmaster.pid ]]; then
    pg pg_ctl -D "$work/data" -m fast -w stop || exit 1
  fi
}
trap stop_private EXIT
pg pg_ctl -D "$work/data" -l "$work/server.log" -o "-c listen_addresses='' -k $work -p 55437" -w start
sql() { pg psql -X -qAt -v ON_ERROR_STOP=1 -d "$@"; }
[[ $(sql postgres -c 'show data_directory') == "$work/data" ]]
pg createdb original
pg createdb recovered
shasum -a 256 "$root/backend/growth/migrate.sql"
sql original -f "$root/backend/growth/migrate.sql"
sql original <<'SQL'
INSERT INTO growth.organizations(name,city,kind,status) VALUES ('Drill Supplier','Pune','supplier','verified'),('Drill Buyer','Pune','buyer','verified');
INSERT INTO growth.members(email,hash,org,role) VALUES ('buyer@example.invalid','disabled',2,'buyer');
INSERT INTO growth.listings(org,title,category,details,price,minimum) VALUES (1,'Box','Packaging','Synthetic',100,5);
INSERT INTO growth.leads(buyer,listing,contact,note) VALUES (2,1,1,'Synthetic inquiry');
SQL
snapshot() {
  sql "$1" <<'SQL'
SELECT row_to_json(r) FROM (
 SELECT o AS supplier,b AS buyer,m AS contact,c AS listing,l AS lead
 FROM growth.leads l JOIN growth.members m ON m.id=l.contact
 JOIN growth.organizations b ON b.id=l.buyer AND b.id=m.org
 JOIN growth.catalog c ON c.id=l.listing JOIN growth.organizations o ON o.id=c.org
) r;
SQL
}
snapshot original > before
[[ $(wc -l < before) -eq 1 ]]
pg pg_dump -Fc --no-owner -f growth.dump original
shasum -a 256 growth.dump > checksum
shasum -a 256 -c checksum
pg pg_restore --list growth.dump > toc
restore() {
  pg pg_restore --exit-on-error --single-transaction --no-owner -d recovered growth.dump
}
# Force a late failure when the archive builds its secondary indexes.
sql recovered <<'SQL'
CREATE FUNCTION public.fail_index() RETURNS event_trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'drill index failure'; END $$;
CREATE EVENT TRIGGER drill_failure ON ddl_command_start WHEN TAG IN ('CREATE INDEX') EXECUTE FUNCTION public.fail_index();
SQL
if restore 2> rollback.log; then echo 'Expected restore failure' >&2; exit 1; fi
grep -F 'drill index failure' rollback.log
[[ $(sql recovered -c "SELECT to_regnamespace('growth') IS NULL") == t ]]
echo 'Rollback verified: growth schema absent'
sql recovered -c 'ALTER EVENT TRIGGER drill_failure DISABLE'
restore
[[ $(sql recovered -c "SELECT has_table_privilege('growth_runtime','growth.listings','SELECT')") == t ]]
snapshot recovered > after
cmp before after
[[ $(sql recovered -c "BEGIN; INSERT INTO growth.organizations(name,city,kind) VALUES ('Probe','Pune','buyer') RETURNING id; ROLLBACK") == 3 ]]
[[ $(sql recovered -c 'SELECT count(*) FROM growth.organizations') == 2 ]]
snapshot original > unchanged
cmp before unchanged
cat checksum
echo 'PASS: linked records, catalog, sequence, write rollback and original snapshot'
