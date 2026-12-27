begin;
set local search_path=growth;
-- A blocked checkout can start over. A late payment on the old one never grants access by itself.
alter table provider_intents add column if not exists abandoned timestamptz;
alter table provider_intents add column if not exists checked timestamptz;
create or replace function abandon_intent(i uuid) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare who int; begin
 select id into who from organizations where id=tenant_id() and kind='supplier' and actor_role()='owner' for update;
 if who is null then raise exception 'Checkout unavailable' using errcode='42501'; end if;
 -- A subscription that can still charge, or that gives access now, is not blocked.
 update provider_intents p set state='closed',abandoned=now(),url=null
  where p.id=i and p.org=who and p.state='ready' and coalesce(p.provider_status,'created') in ('created','halted')
  and not exists(select from provider_settlements s where s.intent=p.id and s.period_end>now());
 return found;
end$$;
revoke all on function abandon_intent(uuid) from public;
grant execute on function abandon_intent(uuid) to growth_runtime;
-- The payment worker has no access to the event log. This function writes only two known events.
create or replace function provider_event(i uuid,started boolean) returns void language sql security definer set search_path=pg_catalog,growth,pg_temp as
 $$insert into events(org,action) select org,case when started then 'subscription_started' else 'subscription_renewed' end from provider_intents where id=i$$;
revoke all on function provider_event(uuid,boolean) from public;
grant execute on function provider_event(uuid,boolean) to growth_payments;
alter table provider_operations drop constraint if exists provider_operations_operation_check;
alter table provider_operations add constraint provider_operations_operation_check check(operation in ('retry_event','bind_intent','clear_review','release_intent')) not valid;
alter table job_runs drop constraint if exists job_runs_name_check;
alter table job_runs add constraint job_runs_name_check check(name ~ '^[a-z_]{1,40}$');

-- Campaigns end when the time is over or the listing is gone. Staff then record the final spend.
create or replace function end_campaigns() returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare n int; begin
 update campaigns set status='ended',reason='The campaign period is over',ended=now() where status='active' and started+days*interval '1 day'<=now();
 get diagnostics n=row_count; return n;
end$$;
revoke all on function end_campaigns() from public;
grant execute on function end_campaigns() to growth_worker;
create or replace function stop_listing_campaigns() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 update campaigns set status=case when status='active' then 'ended' else 'cancelled' end,reason='The listing was removed',ended=now()
  where listing=new.id and status in ('requested','review','proposed','approved','active');
 return null;
end$$;
revoke all on function stop_listing_campaigns() from public;
drop trigger if exists stop_listing_campaigns on listings;
create trigger stop_listing_campaigns after update of removed on listings for each row when(old.removed is null and new.removed is not null) execute function stop_listing_campaigns();
commit;
