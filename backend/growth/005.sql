begin;
set local search_path=growth;
create or replace view listing_labels as
 select l.id,l.title,l.category,l.org from listings l
 where l.org=tenant_id() or actor_role() in ('ads','admin') or
 exists(select from leads d where d.listing=l.id and d.buyer=tenant_id());
grant select on listing_labels to growth_runtime;
alter table password_resets enable row level security;
alter table mfa_steps enable row level security;
do $$begin
 if not exists(select from pg_policies where schemaname='growth' and tablename='password_resets' and policyname='recovery_scope') then
  create policy recovery_scope on password_resets using (
    digest=current_setting('growth.reset',true) or member=actor_id() or
    exists(select from members m where m.id=member and m.email=current_setting('growth.email',true)));
  create policy mfa_scope on mfa_steps using(member=actor_id());
 end if;
end$$;
-- Later auth-boundary migrations replace this ALL policy with a SELECT-only
-- projection. Reapplication must not attach a write predicate to that policy.
do $$begin
 if exists(select from pg_policies where schemaname='growth' and tablename='members'
   and policyname='account_scope' and cmd='ALL') then
  alter policy account_scope on growth.members with check(
   org=growth.tenant_id() or id=growth.actor_id());
 end if;
end$$;
commit;
