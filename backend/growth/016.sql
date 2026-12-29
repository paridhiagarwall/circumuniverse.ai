begin;
set local search_path=growth;
-- In-app notifications, shared by the members of one organization.
create table if not exists notifications(
 id serial primary key, org int not null references organizations,
 kind text not null check(kind in ('inquiry','quote','order')),
 subject text not null, created timestamptz not null default now(), read timestamptz);
create index if not exists notifications_org on notifications(org,id);
alter table notifications enable row level security;
revoke all on notifications from public;
grant select,update(read) on notifications to growth_runtime;
drop policy if exists notification_scope on notifications;
create policy notification_scope on notifications to growth_runtime
 using(org=tenant_id() and actor_role() in ('owner','sales','buyer'))
 with check(org=tenant_id() and actor_role() in ('owner','sales','buyer'));
-- Triggers write the rows, so no application role can create a notification.
create or replace function notify_org() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_table_name='leads' then
  insert into notifications(org,kind,subject) select l.org,'inquiry',l.title from listings l where l.id=new.listing;
 elsif tg_table_name='quotes' then
  insert into notifications(org,kind,subject) select r.buyer,'quote',r.title from requests r where r.id=new.request;
 else
  insert into notifications(org,kind,subject) select q.supplier,'order',r.title from quotes q join requests r on r.id=q.request where q.id=new.quote;
 end if;
 return new;
end$$;
revoke all on function notify_org() from public;
drop trigger if exists notify_inquiry on leads;
create trigger notify_inquiry after insert on leads for each row execute function notify_org();
drop trigger if exists notify_quote on quotes;
create trigger notify_quote after insert on quotes for each row execute function notify_org();
drop trigger if exists notify_order on orders;
create trigger notify_order after insert on orders for each row execute function notify_org();
commit;
