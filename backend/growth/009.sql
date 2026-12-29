-- Separate pre-authentication authority from the ordinary application pool.
begin;
set local search_path=growth;
do $$begin
 if not exists(select from pg_roles where rolname='growth_auth') then
  create role growth_auth login nosuperuser nocreatedb nocreaterole noinherit nobypassrls noreplication;
 elsif exists(select from pg_roles where rolname='growth_auth' and
   (rolsuper or rolcreatedb or rolcreaterole or rolinherit or rolbypassrls or rolreplication or not rolcanlogin)) then
  raise exception 'Unsafe preexisting growth_auth role';
 end if;
 -- A migration role that is not a superuser is always an administrator of the roles it creates. It does not act as them.
 if exists(select from pg_auth_members where (member='growth_auth'::regrole or roleid='growth_auth'::regrole) and not (member=current_user::regrole and admin_option and not inherit_option and not set_option)) then
  raise exception 'growth_auth must have no role memberships or members';
 end if;
end$$;
-- Passwords are provisioned separately. Never grant runtime membership in auth.
grant usage on schema growth to growth_auth;
grant execute on function session_user_id(),tenant_id(),actor_role() to growth_auth;
create or replace function session_user_id() returns int language sql stable security definer
 set search_path=pg_catalog,growth as $$
 select s.member from sessions s join members m on m.id=s.member
 where s.digest=current_setting('growth.digest',true) and s.expires>now() and not m.disabled
$$;
create or replace function actor_id() returns int language sql stable security definer
 set search_path=pg_catalog,growth as $$
 select coalesce(session_user_id(),case
 when session_user='growth_auth' or current_setting('role',true)='growth_auth'
 then nullif(current_setting('growth.actor',true),'')::int end)
$$;
revoke all on function actor_id() from public;
grant execute on function actor_id() to growth_auth,growth_runtime;
revoke insert,delete on sessions from growth_runtime;
revoke all on members from growth_runtime;
-- Explicit projection: future secret columns are not implicitly exposed.
grant select(id,email,org,role,disabled) on members to growth_runtime;
revoke all on password_resets,mfa_steps from growth_runtime;
revoke execute on function register_org(text,text,text,text,text),join_sales(text,text,text) from growth_runtime;
grant execute on function register_org(text,text,text,text,text),join_sales(text,text,text) to growth_auth;
drop policy if exists account_scope on members;
create policy account_scope on members for select to growth_runtime using(id=session_user_id());
-- Auth is trusted to verify passwords and recovery tokens before using actor hints.
grant select,update(hash) on members to growth_auth;
drop policy if exists auth_members on members;
create policy auth_members on members for all to growth_auth using(true) with check(true);
grant select,insert,delete on sessions to growth_auth;
drop policy if exists auth_sessions on sessions;
create policy auth_sessions on sessions for all to growth_auth using(true) with check(true);
grant select,insert,delete,update(digest,expires) on password_resets to growth_auth;
drop policy if exists auth_recovery on password_resets;
create policy auth_recovery on password_resets for all to growth_auth using(true) with check(true);
grant select,insert,update(step) on mfa_steps to growth_auth;
drop policy if exists auth_mfa_steps on mfa_steps;
create policy auth_mfa_steps on mfa_steps for all to growth_auth using(true) with check(true);
-- Authenticated /me reads use session-derived tenant_id; no organization lock grant.
grant select on organizations to growth_auth;
drop policy if exists auth_organization on organizations;
create policy auth_organization on organizations for select to growth_auth using(id=tenant_id());
grant select,insert,update on reviews to growth_auth;
grant select,insert,update,delete on confirmations to growth_auth;
grant insert on events to growth_auth;
drop policy if exists auth_audit_write on events;
create policy auth_audit_write on events for insert to growth_auth with check(
 actor=actor_id() and org=(select m.org from members m where m.id=actor_id())
);
grant usage on sequence events_id_seq to growth_auth;
-- Review/confirmation policies require a session; auth audit permits recovery after revocation.
grant insert(id,member,recovery_email,nonce,ciphertext,tag) on outbox to growth_auth;
drop policy if exists auth_outbox_enqueue on outbox;
create policy auth_outbox_enqueue on outbox for insert to growth_auth with check(
 (member=session_user_id() and exists(select from members m where m.id=member and not m.disabled)) or
 (member is null and recovery_email=current_setting('growth.email',true) and
  exists(select from members m where m.email=recovery_email and not m.disabled))
);
create or replace function end_session() returns boolean language plpgsql security definer
 set search_path=pg_catalog,growth as $$
begin
 delete from sessions where digest=current_setting('growth.digest',true);
 return found;
end$$;
revoke all on function end_session() from public;
grant execute on function end_session() to growth_runtime;
commit;
