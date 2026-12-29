begin;
set local search_path=growth;
do $$begin
 if not exists(select from pg_roles where rolname='growth_delivery') then
  create role growth_delivery login nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
 else
  if exists(select from pg_roles where rolname='growth_delivery' and
    (rolsuper or rolcreatedb or rolcreaterole or rolinherit or rolbypassrls or rolreplication or not rolcanlogin)) then
   raise exception 'Unsafe preexisting growth_delivery role';
  end if;
 end if;
 if exists(select from pg_auth_members a join pg_roles r on r.oid=a.member or r.oid=a.roleid
           where r.rolname='growth_delivery'
           -- A migration role that is not a superuser is always an administrator of the roles it creates. It does not act as them.
           and not (a.member=current_user::regrole and a.admin_option and not a.inherit_option and not a.set_option)) then
  raise exception 'growth_delivery must have no role memberships or members';
 end if;
end$$;
-- No password is embedded here. Provision a distinct private password separately.
create table if not exists outbox(
 id uuid primary key,
 member integer references members(id) on delete cascade,
 recovery_email text,
 nonce bytea not null check(octet_length(nonce)=12),
 ciphertext bytea not null check(octet_length(ciphertext) between 1 and 16384),
 tag bytea not null check(octet_length(tag)=16),
 created timestamptz not null default statement_timestamp(),
 expires timestamptz not null default statement_timestamp()+interval '1 day',
 attempts integer not null default 0 check(attempts between 0 and 5),
 next_attempt timestamptz not null default clock_timestamp(),
 check((member is not null and recovery_email is null) or
       (member is null and recovery_email is not null and length(recovery_email) between 3 and 180)),
 check(expires<=created+interval '1 day')
);
create index if not exists outbox_pending on outbox(next_attempt,created) where attempts<5;
alter table outbox enable row level security;
alter table outbox force row level security;
revoke all on outbox from public,growth_runtime,growth_delivery;
grant insert(id,member,recovery_email,nonce,ciphertext,tag) on outbox to growth_runtime;
grant usage on schema growth to growth_delivery;
grant select,delete on outbox to growth_delivery;
grant update(attempts,next_attempt) on outbox to growth_delivery;
drop policy if exists outbox_enqueue on outbox;
create policy outbox_enqueue on outbox for insert to growth_runtime with check(
 (member=session_user_id() and exists(select from members m where m.id=member and not m.disabled)) or
 (member is null and recovery_email=current_setting('growth.email',true) and
  exists(select from members m where m.email=recovery_email and not m.disabled))
);
drop policy if exists outbox_delivery on outbox;
create policy outbox_delivery on outbox for all to growth_delivery using(true) with check(true);
commit;
