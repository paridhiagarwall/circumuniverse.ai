begin;
set local search_path=growth;
-- Managed advertising. No provider is connected. Outside channels run by hand, and staff enter the results.
alter table campaigns add column if not exists channel text not null default 'marketplace' check(channel in ('marketplace','google','meta','linkedin'));
alter table campaigns add column if not exists region text not null default '' check(length(region)<=200);
alter table campaigns add column if not exists fee int not null default 0 check(fee>=0);
alter table campaigns add column if not exists version int not null default 1;
alter table campaigns add column if not exists proposed_by int references members;
alter table campaigns add column if not exists reference text check(length(reference)<=120);
alter table campaigns add column if not exists reason text check(length(reason) between 1 and 300);
alter table campaigns add column if not exists ended timestamptz;
alter table campaigns drop constraint if exists campaign_status;
alter table campaigns add constraint campaign_status check(status in ('requested','review','proposed','approved','active','ended','completed','cancelled'));
create table if not exists ad_creatives(
 id serial primary key, campaign int not null references campaigns, headline text not null check(length(headline) between 1 and 90),
 body text not null check(length(body) between 1 and 300), state text not null default 'draft' check(state in ('draft','approved','rejected')),
 reason text check(length(reason)<=300), author int not null references members, created timestamptz not null default now());
create index if not exists ad_creatives_campaign on ad_creatives(campaign,id);
-- Money records never change. A mistake needs an adjustment.
create table if not exists ad_entries(
 id serial primary key, campaign int not null references campaigns, kind text not null check(kind in ('budget','fee','spend','refund','adjustment')),
 amount int not null check(amount<>0 and (amount>0 or kind='adjustment')), note text not null default '' check(length(note)<=300),
 actor int not null references members, created timestamptz not null default now());
create index if not exists ad_entries_campaign on ad_entries(campaign,id);
create table if not exists ad_results(
 campaign int not null references campaigns, day date not null, impressions int not null check(impressions>=0), clicks int not null check(clicks between 0 and impressions),
 source text not null check(length(source) between 1 and 200), actor int not null references members, updated timestamptz not null default now(), primary key(campaign,day));
create table if not exists campaign_steps(
 id bigserial primary key, campaign int not null references campaigns, actor int references members, status text not null, note text, at timestamptz not null default now());
create index if not exists campaign_steps_campaign on campaign_steps(campaign,id);

create or replace function guard_campaign() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare staff boolean:=staff_can('ads.manage') or actor_role()='ads'; mine boolean; begin
 -- Jobs and other triggers move campaigns too. The rules below apply to people.
 if session_user_id() is null or pg_trigger_depth()>1 then return new; end if;
 if tg_op='INSERT' then
  if new.status<>'requested' or new.started is not null or new.fee<>0 or new.spend<>0 then raise exception 'A campaign starts as a request' using errcode='23514'; end if;
  return new; end if;
 mine:=coalesce(old.org=tenant_id() and actor_role()='owner',false);
 if new.status<>old.status then
  if not (case new.status
   when 'review' then staff and old.status='requested'
   when 'proposed' then staff and ((old.status='requested' and new.channel='marketplace') or (old.status='review' and old.proposed_by is distinct from session_user_id()))
   when 'requested' then (staff and old.status='review') or (mine and old.status='proposed')
   when 'approved' then mine and old.status='proposed'
   when 'cancelled' then (mine and old.status in ('requested','review','proposed','approved')) or (staff and old.status in ('requested','review','proposed'))
   when 'active' then staff and old.status='approved'
   when 'ended' then (staff or mine) and old.status='active'
   when 'completed' then staff and old.status in ('active','ended') else false end) then
   raise exception 'This campaign step is not allowed' using errcode='23514'; end if;
  new.version:=old.version+1;
 end if;
 -- The approved offer is fixed. The owner agreed to these exact terms.
 if (new.proposal,new.fee,new.budget,new.channel) is distinct from (old.proposal,old.fee,old.budget,old.channel) then
  if old.status in ('approved','active','ended','completed') or new.status='approved' or mine then raise exception 'Approved terms cannot change' using errcode='23514'; end if;
  new.version:=old.version+1;
 end if;
 -- Spend comes from the money records, and the start date from the start itself.
 if new.spend is distinct from old.spend or (new.started is distinct from old.started and new.status<>'active') then
  raise exception 'Spend and start date cannot change here' using errcode='42501'; end if;
 return new;
end$$;
drop trigger if exists guard_campaign on campaigns; create trigger guard_campaign before insert or update on campaigns for each row execute function guard_campaign();
create or replace function log_campaign() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_op='INSERT' or new.status<>old.status then
  insert into campaign_steps(campaign,actor,status,note) values(new.id,session_user_id(),new.status,new.reason); end if;
 if tg_op='UPDATE' and new.status='approved' and old.status<>'approved' and session_user_id() is not null then
  insert into ad_entries(campaign,kind,amount,actor) values(new.id,'budget',new.budget,session_user_id());
  if new.fee>0 then insert into ad_entries(campaign,kind,amount,actor) values(new.id,'fee',new.fee,session_user_id()); end if;
 end if;
 return null;
end$$;
drop trigger if exists log_campaign on campaigns; create trigger log_campaign after insert or update on campaigns for each row execute function log_campaign();
create or replace function guard_ad_entry() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare c campaigns%rowtype; spent bigint; begin
 select * into c from campaigns where id=new.campaign for update;
 if new.kind in ('spend','adjustment','refund') then
  if c.status not in ('active','ended','completed') then raise exception 'Record money after the campaign starts' using errcode='23514'; end if;
  select coalesce(sum(case when kind='refund' then -amount else amount end),0) into spent from ad_entries where campaign=c.id and kind in ('spend','adjustment','refund');
  spent:=spent+case when new.kind='refund' then -new.amount else new.amount end;
  if spent>c.budget then raise exception 'This is more than the approved budget' using errcode='23514'; end if;
  if spent<0 then raise exception 'This is more than the recorded spend' using errcode='23514'; end if;
  update campaigns set spend=spent where id=c.id;
 end if;
 return new;
end$$;
drop trigger if exists guard_ad_entry on ad_entries; create trigger guard_ad_entry before insert on ad_entries for each row execute function guard_ad_entry();
revoke all on function guard_campaign(),log_campaign(),guard_ad_entry() from public;
do $$declare t text; begin
 foreach t in array array['ad_creatives','ad_entries','ad_results','campaign_steps'] loop
  execute format('alter table %I enable row level security',t);
  execute format('revoke all on %I from public',t);
  execute format('grant select on %I to growth_runtime',t);
  execute format('drop policy if exists campaign_read on %I',t);
  -- Row security on campaigns decides who can see the campaign.
  execute format('create policy campaign_read on %I for select to growth_runtime using(exists(select from campaigns c where c.id=campaign))',t);
 end loop;
 foreach t in array array['ad_creatives','ad_entries','ad_results'] loop
  execute format('drop policy if exists staff_add on %I',t);
  execute format('create policy staff_add on %I for insert to growth_runtime with check(staff_can(''ads.manage'') and %I=session_user_id())',t,case t when 'ad_creatives' then 'author' else 'actor' end);
 end loop;
 -- Budget and fee records come only from the customer's approval.
 drop policy staff_add on ad_entries;
 create policy staff_add on ad_entries for insert to growth_runtime with check(staff_can('ads.manage') and actor=session_user_id() and kind in ('spend','refund','adjustment'));
end$$;
grant insert(campaign,headline,body,author),update(state,reason) on ad_creatives to growth_runtime;
grant insert(campaign,kind,amount,note,actor) on ad_entries to growth_runtime;
grant insert(campaign,day,impressions,clicks,source,actor),update(impressions,clicks,source,actor,updated) on ad_results to growth_runtime;
grant usage on sequence ad_creatives_id_seq,ad_entries_id_seq to growth_runtime;
drop policy if exists creative_decide on ad_creatives;
create policy creative_decide on ad_creatives for update to growth_runtime
 using(state='draft' and actor_role()='owner' and exists(select from campaigns c where c.id=campaign and c.org=tenant_id())) with check(state in ('approved','rejected'));
drop policy if exists result_edit on ad_results;
create policy result_edit on ad_results for update to growth_runtime using(staff_can('ads.manage')) with check(staff_can('ads.manage') and actor=session_user_id());
grant update(channel,fee,proposed_by,reference,reason,ended) on campaigns to growth_runtime;
drop policy if exists campaign_staff on campaigns;
create policy campaign_staff on campaigns to growth_runtime using(staff_can('ads.manage')) with check(staff_can('ads.manage'));
-- Older campaigns get their first history row and their recorded spend once.
insert into campaign_steps(campaign,status,note) select id,status,'Imported' from campaigns c where not exists(select from campaign_steps s where s.campaign=c.id);
insert into ad_entries(campaign,kind,amount,note,actor) select l.campaign,'spend',l.amount,'Final spend',l.actor from campaign_ledger l where l.amount>0 and not exists(select from ad_entries e where e.campaign=l.campaign);

-- Only marketplace campaigns change the order of search results.
create or replace view catalog as
 select l.id,l.org,l.title,l.category,l.details,l.price,l.minimum,l.visible,(select c.id from campaigns c where c.listing=l.id and c.status='active' and c.channel='marketplace' and c.started+c.days*interval '1 day'>now() order by c.id desc limit 1) campaign
 from (select *,row_number() over(partition by org order by id) slot from listings where visible) l join organizations o on l.org=o.id
 join plan_catalog p on p.code=plan_now(o.plan,o.ends,o.grace_until)
 left join (select org,sum(amount) extra from plan_grants where kind='listings' and revoked is null and ends>now() group by org) g on g.org=o.id
 where o.status='verified' and l.slot<=p.listings+coalesce(g.extra,0);
commit;
