begin;
set local search_path=growth;
alter table reviews add column if not exists confirmed timestamptz;
alter table members add column if not exists disabled boolean not null default false;
create table if not exists confirmations(
 org int primary key references organizations, member int references members not null,
 digest text not null, expires timestamptz not null);
create table if not exists invitations(
 id serial primary key,org int references organizations not null,email text not null,
 digest text unique not null,expires timestamptz not null,accepted int references members,
 revoked timestamptz);
alter table confirmations enable row level security;
alter table invitations enable row level security;
grant select,insert,update,delete on confirmations to growth_runtime;
grant select,insert,update on invitations to growth_runtime;
grant usage on sequence invitations_id_seq to growth_runtime;
grant update(disabled) on members to growth_runtime;
do $$begin
 if not exists(select from pg_policies where schemaname='growth' and tablename='invitations') then
  create policy confirmations_scope on confirmations using(org=tenant_id() and member=actor_id());
  create policy invitation_scope on invitations using(
   (org=tenant_id() and actor_role()='owner') or digest=current_setting('growth.invite',true));
 end if;
end$$;
-- Owners can revoke only a sales membership created through their invitation.
create or replace function revoke_sales(i int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth as $$
declare who int;
begin
 if actor_role() is distinct from 'owner' then return false; end if;
 update invitations set revoked=now() where id=i and org=tenant_id() and revoked is null returning accepted into who;
 if not found then return false; end if;
 if who is not null then
  update members set disabled=true where org=tenant_id() and id=who and role='sales';
  delete from sessions where member=who;
 end if;
 return true;
end$$;
revoke all on function revoke_sales(int) from public;
grant execute on function revoke_sales(int) to growth_runtime;
revoke update(disabled) on members from growth_runtime;
commit;
