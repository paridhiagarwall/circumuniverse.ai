begin;
set local search_path=growth;
do $$begin
 if not exists(select from pg_roles where rolname='growth_payments') then
  create role growth_payments login nosuperuser nocreatedb nocreaterole noinherit nobypassrls noreplication;
 elsif exists(select from pg_roles where rolname='growth_payments' and
 (rolsuper or rolcreatedb or rolcreaterole or rolinherit or rolbypassrls or rolreplication or not rolcanlogin)) then
  raise exception 'Unsafe preexisting growth_payments role';
 end if;
 -- A migration role that is not a superuser is always an administrator of the roles it creates. It does not act as them.
 if exists(select from pg_auth_members where (member='growth_payments'::regrole or roleid='growth_payments'::regrole) and not (member=current_user::regrole and admin_option and not inherit_option and not set_option)) then
  raise exception 'growth_payments must have no memberships or members';
 end if;
end$$;
create table if not exists provider_intents(
 id uuid primary key, org integer not null references organizations,
 plan text not null check(plan in ('Pro','Scale')), client_key uuid not null,
 provider_plan_id text not null check(length(provider_plan_id) between 1 and 160),
 state text not null default 'queued' check(state in ('queued','working','ready','uncertain','failed','closed')),
 provider_id text unique check(provider_id ~ '^sub_[A-Za-z0-9_-]+$'), url text,
 claimed_at timestamptz,
 provider_status text, last_error text check(last_error in ('creation_uncertain','creation_failed','invalid_response','verification_failed')),
 created timestamptz not null default now(), unique(org,client_key)
);
alter table provider_intents add column if not exists claimed_at timestamptz;
create unique index if not exists provider_intents_active_org on provider_intents(org)
 where state in ('queued','working','ready','uncertain');
create table if not exists provider_events(
 id text primary key check(length(id) between 1 and 200),
 body_hash text not null unique check(body_hash ~ '^[a-f0-9]{64}$'),
 event text not null check(length(event) between 1 and 100),
 subscription_id text not null check(subscription_id ~ '^sub_[A-Za-z0-9_-]+$'),
 payment_id text check(payment_id ~ '^pay_[A-Za-z0-9_-]+$'),
 created_at timestamptz not null,
 attempts integer not null default 0 check(attempts between 0 and 5),
 next_attempt timestamptz not null default now(),
 state text not null default 'queued' check(state in ('queued','processed','ignored','failed')),
 created timestamptz not null default now()
);
create table if not exists provider_settlements(
 payment_id text primary key check(payment_id ~ '^pay_[A-Za-z0-9_-]+$'),
 intent uuid not null references provider_intents,
 amountminor bigint not null check(amountminor>0), currency text not null check(currency='INR'),
 period_end timestamptz not null, created timestamptz not null default now()
);
alter table provider_events add column if not exists attempts integer not null default 0 check(attempts between 0 and 5);
alter table provider_events add column if not exists next_attempt timestamptz not null default now();
create index if not exists provider_events_pending on provider_events(created,id) where state='queued';
do $$declare t text; begin
 foreach t in array array['provider_intents','provider_events','provider_settlements'] loop
  execute format('alter table %I enable row level security',t);
  execute format('alter table %I force row level security',t);
  execute format('revoke all on %I from public,growth_runtime,growth_auth,growth_delivery,growth_payments',t);
  execute format('drop policy if exists payments_worker on %I',t);
  execute format('create policy payments_worker on %I to growth_payments using(true) with check(true)',t);
 end loop;
end$$;
grant usage on schema growth to growth_payments;
grant select,insert,update on provider_intents,provider_events to growth_payments;
grant select,insert on provider_settlements to growth_payments;
grant select on organizations to growth_payments;
grant update(plan,ends,revision) on organizations to growth_payments;
drop policy if exists payments_organization on organizations;
create policy payments_organization on organizations to growth_payments using(true) with check(true);
grant select on provider_intents,provider_settlements to growth_runtime;
grant insert(id,org,plan,client_key,provider_plan_id) on provider_intents to growth_runtime;
drop policy if exists provider_owner_read on provider_intents;
create policy provider_owner_read on provider_intents for select to growth_runtime using(org=tenant_id() and actor_role()='owner');
drop policy if exists provider_owner_enqueue on provider_intents;
create policy provider_owner_enqueue on provider_intents for insert to growth_runtime with check(org=tenant_id() and actor_role()='owner');
drop policy if exists provider_owner_read on provider_settlements;
create policy provider_owner_read on provider_settlements for select to growth_runtime using(
 exists(select from provider_intents i where i.id=intent and i.org=tenant_id() and actor_role()='owner'));
commit;
