begin;
set local search_path=growth;
-- Both sides of an inquiry can exchange messages. Nobody else can read them.
create or replace function lead_counterparty(i int) returns int
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select case when d.buyer=tenant_id() then l.org when l.org=tenant_id() then d.buyer end
 from leads d join listings l on l.id=d.listing where d.id=i and actor_role() in ('owner','sales','buyer')$$;
revoke all on function lead_counterparty(int) from public;
grant execute on function lead_counterparty(int) to growth_runtime;
create table if not exists messages(
 id serial primary key, lead int not null references leads, sender int not null references organizations,
 body text not null check(length(body) between 1 and 1000), created timestamptz not null default now());
create index if not exists messages_lead on messages(lead,id);
alter table messages enable row level security;
revoke all on messages from public;
grant select,insert(lead,sender,body) on messages to growth_runtime;
grant usage on sequence messages_id_seq to growth_runtime;
drop policy if exists message_read on messages;
create policy message_read on messages for select to growth_runtime using(lead_counterparty(lead) is not null);
drop policy if exists message_write on messages;
create policy message_write on messages for insert to growth_runtime
 with check(sender=tenant_id() and lead_counterparty(lead) is not null);
-- Pipeline stage and notes belong to the supplier. The buyer must not read them.
create table if not exists lead_tracking(
 lead int primary key references leads, org int not null references organizations,
 stage text not null default 'new' check(stage in ('new','contacted','quoted','negotiation','won','lost')),
 note text not null default '' check(length(note)<=1000), updated timestamptz not null default now());
alter table lead_tracking enable row level security;
revoke all on lead_tracking from public;
grant select,insert,update(stage,note,updated) on lead_tracking to growth_runtime;
drop policy if exists tracking_scope on lead_tracking;
create policy tracking_scope on lead_tracking to growth_runtime
 using(org=tenant_id() and actor_role() in ('owner','sales'))
 with check(org=tenant_id() and actor_role() in ('owner','sales') and exists(select from leads d join listings l on l.id=d.listing where d.id=lead and l.org=tenant_id()));
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check(kind in ('inquiry','quote','order','message')) not valid;
create or replace function notify_message() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 insert into notifications(org,kind,subject)
 select case when d.buyer=new.sender then l.org else d.buyer end,'message',l.title
 from leads d join listings l on l.id=d.listing where d.id=new.lead;
 return new;
end$$;
revoke all on function notify_message() from public;
drop trigger if exists notify_message on messages;
create trigger notify_message after insert on messages for each row execute function notify_message();
commit;
