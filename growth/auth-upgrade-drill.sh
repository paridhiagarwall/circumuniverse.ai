#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")/.." && pwd)
bin=$(pg_config --bindir)
[[ $("$bin/postgres" -V) == "postgres (PostgreSQL) 17."* ]]
work=$(mktemp -d /tmp/growth-auth-upgrade.XXXXXXXX)
work=$(cd "$work" && pwd -P)
pg(){ env -i PATH="$bin:/usr/bin:/bin" HOME="$work" LC_ALL=C PGHOST="$work" PGPORT=55438 PGUSER=upgrade "$@"; }
pg initdb -D "$work/data" -U upgrade --locale=C -E UTF8 --auth-local=trust --auth-host=reject > "$work/init.log"
stop_private(){ pg pg_ctl -D "$work/data" -m fast -w stop; }
pg pg_ctl -D "$work/data" -l "$work/server.log" -o "-h '' -k $work -p 55438" -w start
trap stop_private EXIT
pg createdb growth
sql(){ pg psql -XqAt -v ON_ERROR_STOP=1 -d growth "$@"; }
for migration in 001 002 003 004 005 006 007 008; do sql -f "$root/backend/growth/$migration.sql"; done
sql <<'SQL'
insert into growth.organizations(name,city,kind,status) values('Upgrade fixture','Pune','platform','verified');
insert into growth.members(email,hash,org,role) values
 ('upgrade-admin@example.test','disabled',1,'admin'),
 ('upgrade-ads@example.test','disabled',1,'ads'),
 ('upgrade-owner@example.test','disabled',1,'owner');
insert into growth.sessions(digest,member) select 'old-'||role,id from growth.members;
SQL
sql -f "$root/backend/growth/009.sql"
sql -f "$root/backend/growth/010.sql"
[[ $(sql -c "select count(*) from growth.sessions where digest in ('old-admin','old-ads')") == 0 ]]
[[ $(sql -c "select count(*) from growth.sessions where digest='old-owner'") == 1 ]]
sql -c "insert into growth.sessions(digest,member) select 'replacement-admin',id from growth.members where role='admin'"
sql -f "$root/backend/growth/migrate.sql"
[[ $(sql -c "select count(*) from growth.sessions where digest='replacement-admin'") == 1 ]]
[[ $(sql -c "select has_table_privilege('growth_runtime','growth.sessions','INSERT')") == f ]]
[[ $(sql -c "select has_column_privilege('growth_runtime','growth.members','hash','SELECT')") == f ]]
echo 'PASS: old privileged sessions revoked once, reapplication preserves replacement sessions and restricted grants'
echo "Private drill evidence $work"
