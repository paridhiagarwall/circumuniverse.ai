begin;
set local search_path=growth;
-- Plans. A plan without an approved price stays not offered, so nobody can buy it.
alter table plan_catalog alter column monthly drop not null;
alter table plan_catalog add column if not exists annual int check(annual>=0);
alter table plan_catalog add column if not exists seats int not null default 2 check(seats>0);
alter table plan_catalog add column if not exists offered boolean not null default false;
insert into plan_catalog(code,listings,monthly,annual,seats,offered) values
 ('Free',2,0,0,2,true),('Starter',8,null,null,3,false),('Pro',20,1499,17988,5,true),('Scale',100,3999,47988,15,true),('Enterprise',1000,null,null,50,false)
 on conflict(code) do update set listings=excluded.listings,monthly=excluded.monthly,annual=excluded.annual,seats=excluded.seats,offered=excluded.offered;
do $$begin
 if not exists(select from pg_constraint where conname='offered_has_price') then
  alter table plan_catalog add constraint offered_has_price check(not offered or (monthly is not null and annual is not null)); end if;
end$$;

-- The billing period, its anchor, the grace period and the next plan are separate facts.
alter table organizations add column if not exists cycle text not null default 'monthly' check(cycle in ('monthly','annual'));
alter table organizations add column if not exists period_start timestamptz;
alter table organizations add column if not exists anchor timestamptz;
alter table organizations add column if not exists next_plan text references plan_catalog;
alter table organizations add column if not exists next_cycle text check(next_cycle in ('monthly','annual'));
alter table organizations add column if not exists trial boolean not null default false;
alter table organizations add column if not exists trial_started timestamptz;
alter table billing_settings add column if not exists trial_days int not null default 14 check(trial_days between 0 and 60);
alter table billing_settings add column if not exists trial_plan text not null default 'Pro' references plan_catalog;
grant select(trial) on organizations to growth_payments;
grant update(cycle,period_start,anchor,next_plan,next_cycle,trial) on organizations to growth_payments;

create or replace function cycle_step(cycle text) returns interval language sql immutable set search_path=pg_catalog as
 $$select case when cycle='annual' then interval '1 year' else interval '1 month' end$$;
-- Counts from the anchor, so a period that starts on 31 January does not drift to the 28th.
create or replace function next_end(anchor timestamptz,after timestamptz,cycle text) returns timestamptz language sql stable set search_path=pg_catalog,growth,pg_temp as
 $$select min(anchor+k*cycle_step(cycle)) from generate_series(1,600) k where anchor+k*cycle_step(cycle)>after$$;

-- Extra allowance that staff grant. Selling add-ons needs approved prices first.
create table if not exists plan_grants(
 id serial primary key, org int not null references organizations, kind text not null check(kind in ('listings','seats')),
 amount int not null check(amount between 1 and 1000), ends timestamptz not null, reason text not null check(length(reason) between 1 and 300),
 actor int not null references members, revoked timestamptz, created timestamptz not null default now());
create index if not exists plan_grants_org on plan_grants(org,kind) where revoked is null;
alter table plan_grants enable row level security;
revoke all on plan_grants from public;
grant select,insert(org,kind,amount,ends,reason,actor),update(revoked) on plan_grants to growth_runtime;
grant usage on sequence plan_grants_id_seq to growth_runtime;
drop policy if exists grant_read on plan_grants;
create policy grant_read on plan_grants for select to growth_runtime using((org=tenant_id() and actor_role()='owner') or staff_can('billing.read'));
drop policy if exists grant_add on plan_grants;
create policy grant_add on plan_grants for insert to growth_runtime with check(staff_can('billing.decide') and actor=session_user_id());
drop policy if exists grant_end on plan_grants;
create policy grant_end on plan_grants for update to growth_runtime using(staff_can('billing.decide')) with check(staff_can('billing.decide'));

create or replace function is_supplier(o int) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select staff_can('billing.decide') and exists(select from organizations where id=o and kind='supplier')$$;
revoke all on function is_supplier(int) from public;
grant execute on function is_supplier(int) to growth_runtime;
create or replace function limit_of(o int,what text) returns int language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select (case what when 'seats' then p.seats else p.listings end
  +coalesce((select sum(g.amount) from plan_grants g where g.org=o and g.kind=what and g.revoked is null and g.ends>now()),0))::int
  from organizations x join plan_catalog p on p.code=plan_now(x.plan,x.ends,x.grace_until) where x.id=o$$;
revoke all on function limit_of(int,text) from public;
create or replace function my_limits() returns table(listings int,seats int,live int,people int,invited int) language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select limit_of(tenant_id(),'listings'),limit_of(tenant_id(),'seats'),
  (select count(*)::int from listings where org=tenant_id() and visible),
  (select count(*)::int from members where org=tenant_id() and not disabled),
  (select count(*)::int from invitations where org=tenant_id() and accepted is null and revoked is null and expires>now()) where tenant_id() is not null$$;
revoke all on function my_limits() from public;
grant execute on function my_limits() to growth_runtime;

-- The oldest listings stay live within the limit. The others are kept and hidden.
create or replace view catalog as
 select l.id,l.org,l.title,l.category,l.details,l.price,l.minimum,l.visible,(select c.id from campaigns c where c.listing=l.id and c.status='active' and c.started+c.days*interval '1 day'>now() order by c.id desc limit 1) campaign
 from listings l join organizations o on l.org=o.id
 join (select id, row_number() over(partition by org order by id) as slot from listings where visible) ranked on ranked.id=l.id
 join plan_catalog p on p.code=plan_now(o.plan,o.ends,o.grace_until)
 left join (select org,sum(amount) extra from plan_grants where kind='listings' and revoked is null and ends>now() group by org) g on g.org=o.id
 where o.status='verified' and ranked.slot<=p.listings+coalesce(g.extra,0);

-- A lower plan never removes people. It only stops new ones.
create or replace function guard_seats() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare used int; allowed int; begin
 -- A colleague who comes back needs a seat too.
 if tg_op='UPDATE' then if new.disabled or not old.disabled then return new; end if; end if;
 perform 1 from organizations where id=new.org and kind<>'platform' for update;
 if not found then return new; end if;
 allowed:=limit_of(new.org,'seats');
 select count(*) into used from members where org=new.org and not disabled;
 if tg_table_name='invitations' then
  used:=used+(select count(*) from invitations where org=new.org and accepted is null and revoked is null and expires>now() and email<>new.email); end if;
 if used>=allowed then raise exception 'All seats in this plan are used' using errcode='23514',constraint='seats'; end if;
 return new;
end$$;
revoke all on function guard_seats() from public;
drop trigger if exists guard_seats on invitations; create trigger guard_seats before insert on invitations for each row execute function guard_seats();
drop trigger if exists guard_seats on members; create trigger guard_seats before insert or update of disabled on members for each row execute function guard_seats();

-- One calculation serves the preview and the change. Amounts are whole rupees.
create or replace function subscription_quote(wanted text,wanted_cycle text)
 returns table(kind text,due int,credit int,starts timestamptz,ends timestamptz) language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare o organizations%rowtype; old_price int; new_price int; share numeric:=0; period_from timestamptz; period_to timestamptz; k int:=0; begin
 if actor_role() is distinct from 'owner' then raise exception 'Subscription unavailable' using errcode='42501'; end if;
 select * into o from organizations where id=tenant_id() and organizations.kind='supplier' and status='verified';
 select case wanted_cycle when 'annual' then annual when 'monthly' then monthly end into new_price from plan_catalog where code=wanted and offered;
 if o.id is null or new_price is null then kind:='unavailable'; return next; return; end if;
 credit:=0; due:=0;
 if o.plan='Free' or o.trial or greatest(o.ends,o.grace_until) is null or greatest(o.ends,o.grace_until)<=now() then
  if wanted='Free' then kind:=case when o.trial and o.ends>now() then 'end_trial' else 'unavailable' end; starts:=now(); return next; return; end if;
  kind:='start'; due:=new_price; starts:=now(); ends:=now()+cycle_step(wanted_cycle); return next; return;
 end if;
 if o.ends<=now() then kind:='late'; return next; return; end if;
 if wanted=o.plan and wanted_cycle=o.cycle then kind:=case when o.next_plan is null then 'same' else 'keep' end; starts:=now(); ends:=o.ends; return next; return; end if;
 select case o.cycle when 'annual' then annual else monthly end into old_price from plan_catalog where code=o.plan;
 -- Each whole period that is paid in advance counts as one. The running period counts by the time that is left.
 period_from:=coalesce(o.period_start,o.ends-cycle_step(o.cycle)); period_to:=o.ends;
 while period_from>now() and k<600 loop
  k:=k+1; share:=share+1; period_to:=period_from; period_from:=coalesce(o.period_start,o.ends-cycle_step(o.cycle))-k*cycle_step(o.cycle);
 end loop;
 share:=share+least(1,greatest(0,extract(epoch from period_to-now())/extract(epoch from period_to-period_from)));
 if old_price is null then kind:='unavailable'; return next; return; end if;
 -- Never move someone down before the paid time ends.
 if wanted='Free' or (select p.listings from plan_catalog p where p.code=wanted)<(select p.listings from plan_catalog p where p.code=o.plan)
  or (wanted=o.plan and wanted_cycle='monthly') then kind:='scheduled'; starts:=o.ends; ends:=case when wanted<>'Free' then o.ends+cycle_step(wanted_cycle) end; return next; return; end if;
 if o.cycle='annual' and wanted_cycle='monthly' then kind:='unavailable'; return next; return; end if;
 credit:=round(old_price*share);
 -- A credit above the new price would be lost, so this change waits.
 if wanted_cycle<>o.cycle and credit>new_price then kind:='unavailable'; credit:=0; return next; return; end if;
 if wanted_cycle=o.cycle then kind:='upgrade'; due:=greatest(0,round(new_price*share)-credit); starts:=now(); ends:=o.ends;
 else kind:='upgrade'; due:=greatest(0,new_price-credit); starts:=now(); ends:=now()+cycle_step(wanted_cycle); end if;
 return next;
end$$;
revoke all on function subscription_quote(text,text) from public;
grant execute on function subscription_quote(text,text) to growth_runtime;

-- Applies one verified step. The simulator records the payment first, in the same transaction.
create or replace function subscription_apply(expected int,step text,wanted text,wanted_cycle text) returns int
 language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare q record; o organizations%rowtype; changed int; begin
 if (select mode from billing_settings where singleton) is distinct from 'fixture' or actor_role() is distinct from 'owner' then
  raise exception 'Subscription change unavailable' using errcode='42501'; end if;
 select * into o from organizations where id=tenant_id() and revision=expected and kind='supplier' and status='verified' for update;
 if not found then return null; end if;
 if step in ('renew','renew_failed') then
  -- After the grace period, the business starts a new period instead.
  if o.plan='Free' or o.trial or o.next_plan='Free' or o.ends+(select grace_days from billing_settings where singleton)*interval '1 day'<=now() then return null; end if;
  if step='renew_failed' then
   update organizations set revision=revision+1,grace_until=ends+(select grace_days from billing_settings where singleton)*interval '1 day' where id=o.id returning id into changed;
   return changed; end if;
  -- The new period starts where the old one ended, however late the payment came.
  update organizations set revision=revision+1,plan=coalesce(o.next_plan,o.plan),cycle=coalesce(o.next_cycle,o.cycle),period_start=o.ends,
   anchor=case when coalesce(o.next_cycle,o.cycle)<>o.cycle then o.ends else coalesce(o.anchor,o.ends) end,
   ends=next_end(case when coalesce(o.next_cycle,o.cycle)<>o.cycle then o.ends else coalesce(o.anchor,o.ends) end,o.ends,coalesce(o.next_cycle,o.cycle)),
   next_plan=null,next_cycle=null,grace_until=null where id=o.id returning id into changed;
  return changed;
 end if;
 select * into q from subscription_quote(wanted,wanted_cycle);
 if q.kind is distinct from step then return null; end if;
 if step in ('start','upgrade') then
  update organizations set revision=revision+1,plan=wanted,cycle=wanted_cycle,
   period_start=case when step='upgrade' and wanted_cycle=o.cycle then coalesce(o.period_start,q.ends-cycle_step(o.cycle)) else q.starts end,
   anchor=case when step='upgrade' and wanted_cycle=o.cycle then coalesce(o.anchor,q.ends) else q.starts end,
   ends=q.ends,grace_until=null,next_plan=null,next_cycle=null,trial=false where id=o.id returning id into changed;
 elsif step='scheduled' then
  update organizations set revision=revision+1,next_plan=wanted,next_cycle=case when wanted<>'Free' then wanted_cycle end where id=o.id returning id into changed;
 elsif step='keep' then
  update organizations set revision=revision+1,next_plan=null,next_cycle=null where id=o.id returning id into changed;
 elsif step='end_trial' then
  update organizations set revision=revision+1,plan='Free',ends=null,trial=false where id=o.id returning id into changed;
 end if;
 return changed;
end$$;
revoke all on function subscription_apply(int,text,text,text) from public;
grant execute on function subscription_apply(int,text,text,text) to growth_runtime;

-- One trial for each business, before any paid plan. No payment and no automatic charge.
create or replace function start_trial() returns timestamptz language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare until timestamptz; s billing_settings%rowtype; begin
 if actor_role() is distinct from 'owner' then raise exception 'Trial unavailable' using errcode='42501'; end if;
 select * into s from billing_settings where singleton;
 if s.trial_days=0 then return null; end if;
 update organizations o set plan=s.trial_plan,cycle='monthly',ends=now()+s.trial_days*interval '1 day',period_start=now(),anchor=null,grace_until=null,
  next_plan=null,next_cycle=null,trial=true,trial_started=now()
  where o.id=tenant_id() and o.kind='supplier' and o.status='verified' and o.trial_started is null and o.plan='Free'
   and not exists(select from payments p where p.org=o.id and p.outcome='paid') and not exists(select from provider_intents i where i.org=o.id and i.state<>'failed')
  returning ends into until;
 return until;
end$$;
revoke all on function start_trial() from public;
grant execute on function start_trial() to growth_runtime;
grant select(trial_days,trial_plan) on billing_settings to growth_runtime;

-- A provider subscription is monthly or annual for its whole life. A change needs a new one.
alter table provider_intents add column if not exists cycle text not null default 'monthly' check(cycle in ('monthly','annual'));
grant insert(cycle) on provider_intents to growth_runtime;

-- An agreed Enterprise contract. Staff record it. It moves no money.
create or replace function assign_enterprise(target int,months int) returns timestamptz language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare until timestamptz; begin
 if not staff_can('billing.decide') then raise exception 'Contract unavailable' using errcode='42501'; end if;
 if months is null or months not between 1 and 36 then raise exception 'Invalid term' using errcode='22023'; end if;
 update organizations set plan='Enterprise',cycle='annual',period_start=now(),anchor=now(),ends=now()+months*interval '1 month',grace_until=null,
  next_plan=null,next_cycle=null,trial=false,revision=revision+case when (select mode from billing_settings where singleton)='fixture' then 0 else 1 end
  where id=target and kind='supplier' and status='verified'
   and not exists(select from provider_intents i where i.org=target and i.state in ('queued','working','ready','uncertain')) returning ends into until;
 return until;
end$$;
revoke all on function assign_enterprise(int,int) from public;
grant execute on function assign_enterprise(int,int) to growth_runtime;

-- The older simulator command stays. It now clears the newer fields, so the two agree.
create or replace function apply_fixture_entitlement(expected integer,failed boolean,next_plan text,renewal boolean)
 returns integer language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
#variable_conflict use_column
declare changed integer; wanted text:=$3;
begin
 if (select mode from billing_settings where singleton) is distinct from 'fixture'
 or actor_role() is distinct from 'owner' or not exists(select from organizations where id=tenant_id() and kind='supplier' and status='verified')
 then raise exception 'Fixture entitlement unavailable' using errcode='42501'; end if;
 if $1<0 or $1 is null or $2 is null or $4 is null or not exists(select from plan_catalog where code=wanted and offered) then
  raise exception 'Invalid fixture transition'; end if;
 -- A trial has no renewal, so it gets no grace days.
 if $4 and exists(select from organizations where id=tenant_id() and trial) then return null; end if;
 if $2 then
  update organizations set revision=revision+1,grace_until=case when $4 then ends+(select grace_days from billing_settings where singleton)*interval '1 day' else grace_until end
   where id=tenant_id() and revision=$1 returning id into changed;
 else
  update organizations set revision=revision+1,plan=wanted,cycle='monthly',grace_until=null,next_plan=null,next_cycle=null,trial=false,
   period_start=case when wanted='Free' then null when $4 then ends else now() end,
   anchor=case when wanted='Free' then null when $4 then coalesce(anchor,ends) else now() end,
   ends=case when wanted='Free' then null when $4 then next_end(coalesce(anchor,ends),ends,'monthly') else now()+interval '1 month' end
   where id=tenant_id() and revision=$1 returning id into changed;
 end if;
 return changed;
end$$;
commit;
