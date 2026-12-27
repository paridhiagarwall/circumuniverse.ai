begin;
set local search_path=growth;
-- Staff permissions. A platform member's role maps to named permissions, and SQL enforces them.
create table if not exists role_permissions(role text not null, permission text not null, primary key(role,permission));
revoke all on role_permissions from public;
grant select on role_permissions to growth_runtime,growth_auth;
insert into role_permissions(role,permission)
select r.role,p from (values
 ('admin',array['overview.read','accounts.read','accounts.suspend','businesses.verify','listings.moderate','billing.read','billing.decide','ads.manage','support.read','support.write','customers.read','engage.read','engage.write','engage.publish','analytics.read','flags.write','jobs.read','audit.read','staff.manage','approvals.decide']),
 ('finance',array['overview.read','billing.read','billing.decide','analytics.read','approvals.decide']),
 ('marketplace',array['overview.read','accounts.read','listings.moderate','support.read']),
 ('verifier',array['overview.read','accounts.read','businesses.verify']),
 ('ads',array['ads.manage']),
 ('support',array['overview.read','accounts.read','support.read','support.write','customers.read']),
 ('success',array['overview.read','accounts.read','support.read','support.write','customers.read','engage.read','analytics.read']),
 ('engagement',array['overview.read','customers.read','engage.read','engage.write','analytics.read']),
 ('analyst',array['overview.read','analytics.read']),
 ('security',array['overview.read','accounts.read','accounts.suspend','audit.read','jobs.read','flags.write','approvals.decide']),
 ('auditor',array['overview.read','accounts.read','billing.read','support.read','engage.read','analytics.read','audit.read','jobs.read'])
) r(role,permissions), unnest(r.permissions) p on conflict do nothing;
-- True only for a signed-in, enabled member of the platform organization.
create or replace function staff_can(wanted text) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from members m join organizations o on o.id=m.org join role_permissions p on p.role=m.role
  where m.id=session_user_id() and not m.disabled and o.kind='platform' and p.permission=wanted)$$;
create or replace function staff_permissions() returns text[] language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select coalesce(array_agg(p.permission order by p.permission),'{}') from members m join organizations o on o.id=m.org join role_permissions p on p.role=m.role
  where m.id=session_user_id() and not m.disabled and o.kind='platform'$$;
revoke all on function staff_can(text),staff_permissions() from public;
grant execute on function staff_can(text),staff_permissions() to growth_runtime,growth_auth;
commit;
