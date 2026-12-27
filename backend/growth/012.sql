begin;
set local search_path=growth;
create table if not exists billing_settings(singleton boolean primary key default true check(singleton),mode text not null check(mode in ('fixture','provider_fixture','razorpay_test')));
insert into billing_settings(singleton,mode) values(true,'fixture') on conflict do nothing;
revoke all on billing_settings from public,growth_runtime,growth_auth,growth_delivery,growth_payments;
grant select on billing_settings to growth_runtime,growth_payments;
revoke update(plan,ends,revision) on organizations from growth_runtime;
-- Legacy simulation remains atomic but cannot run in a provider-configured database.
create or replace function apply_fixture_entitlement(expected integer,failed boolean,next_plan text,renewal boolean)
 returns integer language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare changed integer;
begin
 if (select mode from growth.billing_settings where singleton) is distinct from 'fixture'
 or growth.actor_role() is distinct from 'owner' or not exists(select from growth.organizations where id=growth.tenant_id() and kind='supplier' and status='verified')
 then raise exception 'Fixture entitlement unavailable' using errcode='42501'; end if;
 if expected<0 or expected is null or failed is null or renewal is null or next_plan is null or next_plan not in ('Free','Pro','Scale') then
  raise exception 'Invalid fixture transition'; end if;
 update growth.organizations set revision=revision+1,
  plan=case when failed then plan else next_plan end,
  ends=case when failed then ends when next_plan='Free' then null when renewal then ends+interval '1 month' else now()+interval '1 month' end
 where id=growth.tenant_id() and revision=expected returning id into changed;
 return changed;
end$$;
revoke all on function apply_fixture_entitlement(integer,boolean,text,boolean) from public;
grant execute on function apply_fixture_entitlement(integer,boolean,text,boolean) to growth_runtime;
-- pg_temp must be explicit and last for every privileged function, including older migrations.
do $$declare fn record; begin
 for fn in select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='growth' and p.prosecdef loop
  execute format('alter function %I.%I(%s) set search_path=pg_catalog,growth,pg_temp',fn.nspname,fn.proname,fn.args);
 end loop;
end$$;
commit;
