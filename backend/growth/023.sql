begin;
set local search_path=growth;
-- Scheduled work has its own identity. It can run named functions and nothing else.
do $$begin
 if not exists(select from pg_roles where rolname='growth_worker') then
  create role growth_worker login nosuperuser nocreatedb nocreaterole noinherit nobypassrls noreplication;
 elsif exists(select from pg_roles where rolname='growth_worker' and
   (rolsuper or rolcreatedb or rolcreaterole or rolinherit or rolbypassrls or rolreplication or not rolcanlogin)) then
  raise exception 'Unsafe preexisting growth_worker role';
 end if;
 -- A migration role that is not a superuser is always an administrator of the roles it creates. It does not act as them.
 if exists(select from pg_auth_members where (member='growth_worker'::regrole or roleid='growth_worker'::regrole) and not (member=current_user::regrole and admin_option and not inherit_option and not set_option)) then
  raise exception 'growth_worker must have no role memberships or members';
 end if;
end$$;
grant usage on schema growth to growth_worker;
-- A transaction pooler ignores connection options, so each role carries its own search path.
do $$declare r text; begin
 foreach r in array array['growth_runtime','growth_auth','growth_delivery','growth_payments','growth_worker'] loop
  execute format('alter role %I set search_path=growth',r);
 end loop;
end$$;
-- Request counters shared by every server instance. Keys are hashed before they arrive.
create table if not exists rate_limits(key text not null check(length(key)=64), slot timestamptz not null, hits int not null default 1, primary key(key,slot));
create index if not exists rate_limits_slot on rate_limits(slot);
alter table rate_limits enable row level security;
revoke all on rate_limits from public;
create or replace function hit_limit(k text,seconds int) returns table(hits int,reset timestamptz)
 language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare s timestamptz; begin
 if seconds not between 1 and 86400 then raise exception 'Invalid window' using errcode='22023'; end if;
 s:=to_timestamp(floor(extract(epoch from clock_timestamp())/seconds)*seconds);
 return query insert into rate_limits as r(key,slot) values(k,s) on conflict(key,slot) do update set hits=r.hits+1
  returning r.hits,s+seconds*interval '1 second';
end$$;
revoke all on function hit_limit(text,int) from public;
-- A correct password clears the failures of that account.
create or replace function clear_limit(k text) returns void language sql security definer set search_path=pg_catalog,growth,pg_temp as
 $$delete from rate_limits where key=k$$;
revoke all on function clear_limit(text) from public;
grant execute on function hit_limit(text,int) to growth_runtime,growth_auth;
grant execute on function clear_limit(text) to growth_auth;
-- One line per scheduled run. Failures keep an error code, never a message.
create table if not exists job_runs(
 id bigserial primary key, name text not null check(name in ('mail','maintenance','engagement')),
 started timestamptz not null default clock_timestamp(), finished timestamptz, ok boolean, detail jsonb not null default '{}');
create index if not exists job_runs_name on job_runs(name,id desc);
alter table job_runs enable row level security;
revoke all on job_runs from public;
grant select on job_runs to growth_runtime;
drop policy if exists job_runs_read on job_runs;
create policy job_runs_read on job_runs for select to growth_runtime using(actor_role()='admin');
create or replace function start_job(job text) returns bigint language sql security definer set search_path=pg_catalog,growth,pg_temp as
 $$insert into job_runs(name) values(job) returning id$$;
create or replace function finish_job(run bigint,success boolean,info jsonb) returns void language sql security definer set search_path=pg_catalog,growth,pg_temp as
 $$update job_runs set finished=clock_timestamp(),ok=success,detail=info where id=run and finished is null$$;
-- Bounded cleanup. A second caller returns at once instead of waiting.
create or replace function run_maintenance() returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare limits int; ended int; old_receipts int; old_runs int; begin
 if not pg_try_advisory_xact_lock(741743,23) then return '{"skipped":true}'; end if;
 delete from rate_limits where ctid=any(array(select ctid from rate_limits where slot<now()-interval '25 hours' limit 5000)); get diagnostics limits=row_count;
 delete from sessions where ctid=any(array(select ctid from sessions where expires<now() limit 5000)); get diagnostics ended=row_count;
 delete from receipts where ctid=any(array(select ctid from receipts where created<now()-interval '30 days' limit 5000)); get diagnostics old_receipts=row_count;
 delete from job_runs where ctid=any(array(select ctid from job_runs where started<now()-interval '30 days' limit 5000)); get diagnostics old_runs=row_count;
 return jsonb_build_object('rate_limits',limits,'sessions',ended,'receipts',old_receipts,'job_runs',old_runs);
end$$;
revoke all on function start_job(text),finish_job(bigint,boolean,jsonb),run_maintenance() from public;
grant execute on function start_job(text),finish_job(bigint,boolean,jsonb),run_maintenance() to growth_worker;
commit;
