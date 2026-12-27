begin;
set local search_path=growth;
-- Refund totals come from the provider payment record. One row per payment, never decreasing.
create table if not exists provider_refunds(
 payment_id text primary key check(payment_id ~ '^pay_[A-Za-z0-9_-]+$'),
 intent uuid not null references provider_intents, paidminor bigint not null check(paidminor>0),
 refundedminor bigint not null check(refundedminor between 1 and paidminor),
 state text not null default 'open' check(state in ('open','kept','ended')),
 reviewer integer references members, note text check(length(note) between 1 and 300),
 observed timestamptz not null default now(), decided timestamptz,
 check((state='open')=(decided is null)), check((decided is null)=(reviewer is null)));
create index if not exists provider_refunds_open on provider_refunds(observed) where state='open';
alter table provider_refunds enable row level security;
revoke all on provider_refunds from public,growth_runtime,growth_auth,growth_delivery,growth_payments;
grant select,insert,update(refundedminor,state,reviewer,note,decided) on provider_refunds to growth_payments;
grant select on provider_refunds to growth_runtime;
drop policy if exists payments_worker on provider_refunds;
create policy payments_worker on provider_refunds to growth_payments using(true) with check(true);
drop policy if exists refund_read on provider_refunds;
create policy refund_read on provider_refunds for select to growth_runtime using(
 actor_role()='admin' or (actor_role()='owner' and exists(select from provider_intents i where i.id=intent and i.org=tenant_id())));

drop policy if exists provider_admin_read on provider_intents;
create policy provider_admin_read on provider_intents for select to growth_runtime using(actor_role()='admin');

-- Grace is always counted from the unpaid period end, so repeated failures cannot extend it.
alter table billing_settings add column if not exists grace_days int not null default 3 check(grace_days between 0 and 14);
alter table organizations add column if not exists grace_until timestamptz;
grant update(grace_until) on organizations to growth_payments;
-- One table holds the limits that SQL enforces. backend/growth/plans.js holds the same values
-- for the website and the server, and the server refuses to start when they differ.
create table if not exists plan_catalog(
 code text primary key, listings int not null check(listings>0), monthly int not null check(monthly>=0));
insert into plan_catalog values('Free',2,0),('Pro',20,1499),('Scale',100,3999)
 on conflict(code) do update set listings=excluded.listings,monthly=excluded.monthly;
revoke all on plan_catalog from public;
grant select on plan_catalog to growth_runtime,growth_auth,growth_payments;
create or replace function plan_now(plan text,ends timestamptz,grace timestamptz) returns text
 language sql stable set search_path=pg_catalog,pg_temp as $$select case when greatest(ends,grace)>now() then plan else 'Free' end$$;
revoke all on function plan_now(text,timestamptz,timestamptz) from public;
grant execute on function plan_now(text,timestamptz,timestamptz) to growth_runtime,growth_auth,growth_payments;
create or replace view catalog as
 select l.id,l.org,l.title,l.category,l.details,l.price,l.minimum,l.visible,(select c.id from campaigns c where c.listing=l.id and c.status='active' and c.started+c.days*interval '1 day'>now() order by c.id desc limit 1) campaign
 from listings l join organizations o on l.org=o.id
 join (select id, row_number() over(partition by org order by id) as slot from listings where visible) ranked on ranked.id=l.id
 join plan_catalog p on p.code=plan_now(o.plan,o.ends,o.grace_until)
 where o.status='verified' and ranked.slot<=p.listings;

create or replace function apply_fixture_entitlement(expected integer,failed boolean,next_plan text,renewal boolean)
 returns integer language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare changed integer;
begin
 if (select mode from growth.billing_settings where singleton) is distinct from 'fixture'
 or growth.actor_role() is distinct from 'owner' or not exists(select from growth.organizations where id=growth.tenant_id() and kind='supplier' and status='verified')
 then raise exception 'Fixture entitlement unavailable' using errcode='42501'; end if;
 if expected<0 or expected is null or failed is null or renewal is null or next_plan is null or not exists(select from growth.plan_catalog where code=next_plan) then
  raise exception 'Invalid fixture transition'; end if;
 update growth.organizations set revision=revision+1,
  plan=case when failed then plan else next_plan end,
  -- A late renewal starts at the old period end, so the billing date does not move.
  ends=case when failed then ends when next_plan='Free' then null when renewal then ends+interval '1 month' else now()+interval '1 month' end,
  grace_until=case when failed and renewal then ends+(select grace_days from growth.billing_settings where singleton)*interval '1 day'
   when failed then grace_until end
 where id=growth.tenant_id() and revision=expected returning id into changed;
 return changed;
end$$;

-- A reviewer keeps or ends access after a refund. This never sends money.
create or replace function decide_refund(payment text,decision text,remark text) returns boolean
 language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare found_refund provider_refunds%rowtype; owner_org int;
begin
 if actor_role() is distinct from 'admin' then raise exception 'Refund review unavailable' using errcode='42501'; end if;
 if decision is null or decision not in ('kept','ended') then raise exception 'Invalid decision' using errcode='22023'; end if;
 select * into found_refund from provider_refunds where payment_id=payment and state='open' for update;
 if not found then return false; end if;
 update provider_refunds set state=decision,reviewer=session_user_id(),note=remark,decided=now() where payment_id=payment;
 select org into owner_org from provider_intents where id=found_refund.intent for update;
 -- Only the period bought by this payment can end. A later paid period stays.
 if decision='ended' then
  update organizations o set plan='Free',ends=null,grace_until=null,revision=revision+1
   from provider_settlements s where o.id=owner_org and s.payment_id=payment and s.period_end=o.ends;
 end if;
 update provider_intents i set review_required=false where i.id=found_refund.intent
  and not exists(select from provider_refunds r where r.intent=i.id and r.state='open');
 return true;
end$$;
revoke all on function decide_refund(text,text,text) from public;
grant execute on function decide_refund(text,text,text) to growth_runtime;
commit;
