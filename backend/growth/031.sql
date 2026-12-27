begin;
set local search_path=growth;
-- One conversation for each inquiry, and one for each request between its buyer and one supplier.
create table if not exists threads(
 id serial primary key, buyer int not null references organizations, supplier int not null references organizations,
 lead int unique references leads, request int references requests, created timestamptz not null default now(),
 check((lead is null)<>(request is null)), unique(request,supplier));
create index if not exists threads_buyer on threads(buyer);
create index if not exists threads_supplier on threads(supplier);
alter table messages add column if not exists thread int references threads;
alter table messages add column if not exists key uuid;
alter table messages alter column lead drop not null;
create unique index if not exists messages_key on messages(thread,sender,key) where key is not null;
create index if not exists messages_thread on messages(thread,id);
create or replace function thread_for(l int,r int,s int) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare t int; linked int; begin
 -- A quotation that came from an inquiry stays in the conversation of that inquiry.
 if r is not null then select lead into linked from requests where id=r; l:=coalesce(l,linked); end if;
 if l is not null then
  insert into threads(buyer,supplier,lead) select d.buyer,i.org,d.id from leads d join listings i on i.id=d.listing where d.id=l on conflict do nothing;
  select id into t from threads where lead=l;
 else
  insert into threads(buyer,supplier,request) select buyer,s,id from requests where id=r on conflict do nothing;
  select id into t from threads where request=r and supplier=s;
 end if;
 return t;
end$$;
revoke all on function thread_for(int,int,int) from public;
-- What each person has read. Nobody else can see it, not even a colleague.
do $$begin
 if to_regclass('growth.thread_reads') is null then
  create table thread_reads(thread int not null references threads, member int not null references members on delete cascade, last int not null check(last>=0), primary key(thread,member));
  perform thread_for(id,null,null) from leads order by id;
  perform thread_for(null,p.request,q.supplier) from orders p join quotes q on q.id=p.quote order by p.id;
  update messages m set thread=t.id from threads t where t.lead=m.lead and m.thread is null;
  -- The history before this table does not count as unread.
  insert into thread_reads select t.id,m.id,(select max(x.id) from messages x where x.thread=t.id) from threads t join members m on m.org in (t.buyer,t.supplier) where exists(select from messages x where x.thread=t.id);
 end if;
end$$;
alter table messages alter column thread set not null;
alter table threads enable row level security;
alter table thread_reads enable row level security;
revoke all on threads,thread_reads from public,growth_runtime;
grant select on threads to growth_runtime;
grant select,insert,update(last) on thread_reads to growth_runtime;
grant insert(thread,sender,body,key) on messages to growth_runtime;
drop policy if exists thread_read on threads;
create policy thread_read on threads for select to growth_runtime using((buyer=tenant_id() and actor_role()='buyer') or (supplier=tenant_id() and actor_role() in ('owner','sales')));
drop policy if exists own_reads on thread_reads;
create policy own_reads on thread_reads to growth_runtime using(member=session_user_id()) with check(member=session_user_id() and exists(select from threads t where t.id=thread));
-- These replace the policies of 018, which knew inquiries only.
drop policy if exists message_read on messages;
create policy message_read on messages for select to growth_runtime using(exists(select from threads t where t.id=thread));
drop policy if exists message_write on messages;
create policy message_write on messages for insert to growth_runtime with check(sender=tenant_id() and exists(select from threads t where t.id=thread));
create or replace function place_message() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if new.thread is null then new.thread:=thread_for(new.lead,null,null); end if;
 select lead into new.lead from threads where id=new.thread;
 return new;
end$$;
drop trigger if exists place_message on messages; create trigger place_message before insert on messages for each row execute function place_message();
create or replace function open_thread() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_table_name='leads' then perform thread_for(new.id,null,null);
 else perform thread_for(null,new.request,(select supplier from quotes where id=new.quote)); end if;
 return null;
end$$;
drop trigger if exists open_thread on leads; create trigger open_thread after insert on leads for each row execute function open_thread();
drop trigger if exists open_thread on orders; create trigger open_thread after insert on orders for each row execute function open_thread();
-- Finds or opens the conversation about a request. A buyer can write only to suppliers that it invited or that quoted.
create or replace function start_thread(r int,s int) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare q requests%rowtype; begin
 select * into q from requests where id=r;
 if actor_role()='buyer' then
  if q.buyer is distinct from tenant_id() or s is null or not (exists(select from quotes where request=r and supplier=s) or exists(select from request_invites where request=r and supplier=s)) then return null; end if;
 elsif actor_role() in ('owner','sales') then
  s:=tenant_id();
  if q.id is null or not (exists(select from quotes where request=r and supplier=s) or (q.status='open' and q.expires>now() and coalesce(q.private_to,s)=s)) then return null; end if;
 else return null; end if;
 return thread_for(null,r,s);
end$$;
revoke all on function start_thread(int,int) from public;
grant execute on function start_thread(int,int) to growth_runtime;

-- Notices for messages. An unread notice for the same conversation is enough.
create or replace function notify_message() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 perform tell_org(o.other,'message',coalesce(l.title,r.title),(select name from organizations where id=new.sender)||' sent a message.','thread:'||t.id)
  from threads t cross join lateral (select case when t.buyer=new.sender then t.supplier else t.buyer end other) o
  left join leads d on d.id=t.lead left join listings l on l.id=d.listing left join requests r on r.id=t.request
  where t.id=new.thread and not exists(select from notifications n where n.org=o.other and n.kind='message' and n.target='thread:'||t.id and n.read is null);
 return new;
end$$;
create or replace function notify_business() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if new.kind='platform' then return null; end if;
 if new.status<>old.status then
  perform tell_org(new.id,'verification',new.name,case when new.status='verified' and old.status='suspended' then 'Your business is active again.' when new.status='verified' then 'Your business is verified. You can trade now.'
   when new.status='rejected' then 'Your verification needs an update.' when new.status='suspended' then 'Your business is suspended.' else 'Your verification is in review.' end,null);
 end if;
 -- The organization row is the one place that the simulator and the provider both write.
 if new.grace_until is not null and old.grace_until is null then
  perform tell_org(new.id,'billing',new.plan||' plan','The payment failed. Your plan stays active until '||to_char(new.grace_until at time zone 'Asia/Kolkata','DD Mon YYYY')||'.','billing');
 elsif new.plan<>'Free' and new.ends is not null and new.ends>coalesce(old.ends,'-infinity') and new.revision<>old.revision then
  perform tell_org(new.id,'billing',new.plan||' plan',case when old.plan=new.plan and old.cycle=new.cycle and not old.trial then 'Your plan is renewed until ' else 'Your plan is active until ' end
   ||to_char(new.ends at time zone 'Asia/Kolkata','DD Mon YYYY')||'.','billing');
 end if;
 return null;
end$$;
create or replace function notify_team() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if new.role='sales' and not new.disabled and (tg_op='INSERT' or old.disabled) then perform tell_org(new.org,'team',new.email,'A colleague joined your team.','team'); end if;
 return null;
end$$;
create or replace function notify_campaign() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if new.status<>old.status and new.status in ('proposed','approved','active','ended','completed','cancelled') then
  perform tell_org(new.org,'campaign',l.title,case new.status when 'proposed' then 'A campaign proposal waits for your decision.' when 'approved' then 'The campaign is approved.' when 'active' then 'The campaign started.'
   when 'ended' then 'The campaign ended.' when 'completed' then 'The campaign is complete.' else 'The campaign is cancelled.' end,'campaign:'||new.id) from listings l where l.id=new.listing;
 end if;
 return null;
end$$;
revoke all on function place_message(),open_thread(),notify_message(),notify_business(),notify_team(),notify_campaign() from public;
drop trigger if exists notify_business on organizations; create trigger notify_business after update on organizations for each row execute function notify_business();
drop trigger if exists notify_team on members; create trigger notify_team after insert or update of disabled on members for each row execute function notify_team();
drop trigger if exists notify_campaign on campaigns; create trigger notify_campaign after update on campaigns for each row execute function notify_campaign();

-- Each person hides the kinds that they do not want. Security, billing and orders always show.
create table if not exists muted_kinds(member int not null references members on delete cascade,
 kind text not null check(kind in ('inquiry','quote','message','guidance','request','verification','team','campaign')), primary key(member,kind));
alter table muted_kinds enable row level security;
revoke all on muted_kinds from public;
grant select,insert,delete on muted_kinds to growth_runtime;
drop policy if exists own_choice on muted_kinds;
create policy own_choice on muted_kinds to growth_runtime using(member=session_user_id()) with check(member=session_user_id());
drop policy if exists muted on notifications;
create policy muted on notifications as restrictive to growth_runtime using(not exists(select from muted_kinds m where m.kind=notifications.kind));
commit;
