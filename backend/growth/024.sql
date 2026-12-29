begin;
set local search_path=growth;
-- Supplier CRM. A deal is one opportunity. Marketplace inquiries, quotations and orders feed it.
create table if not exists contacts(
 id serial primary key, org int not null references organizations, name text not null check(length(name) between 1 and 120),
 company text not null default '' check(length(company)<=120), email text check(length(email)<=180), phone text check(length(phone)<=30),
 tags text[] not null default '{}' check(cardinality(tags)<=10), source text not null check(source in ('inquiry','rfq','manual','import')),
 partner int references organizations, created timestamptz not null default now(), updated timestamptz not null default now(), unique(id,org));
create unique index if not exists contacts_email on contacts(org,lower(email)) where email is not null;
create unique index if not exists contacts_partner on contacts(org,partner) where partner is not null;
create table if not exists deals(
 id serial primary key, org int not null references organizations, contact int not null, foreign key(contact,org) references contacts(id,org),
 lead int unique references leads, quote int unique references quotes, title text not null check(length(title) between 1 and 300),
 value int check(value>=0), stage text not null default 'new' check(stage in ('new','contacted','qualified','quoted','negotiation','won','lost')),
 priority text not null default 'normal' check(priority in ('low','normal','high')), owner int references members,
 tags text[] not null default '{}' check(cardinality(tags)<=10), lost_reason text check(length(lost_reason) between 1 and 300),
 source text not null check(source in ('inquiry','demo','campaign','rfq','manual')), version int not null default 1,
 created timestamptz not null default now(), updated timestamptz not null default now(), closed timestamptz, unique(id,org),
 check((stage='lost')=(lost_reason is not null)));
create index if not exists deals_board on deals(org,stage,updated desc);
create table if not exists deal_activity(
 id bigserial primary key, org int not null, deal int not null, foreign key(deal,org) references deals(id,org), actor int references members,
 kind text not null check(kind in ('created','note','stage','owner')), body text not null default '' check(length(body)<=1000), at timestamptz not null default now());
create index if not exists deal_activity_deal on deal_activity(deal,id desc);
create table if not exists tasks(
 id serial primary key, org int not null references organizations, deal int, foreign key(deal,org) references deals(id,org),
 title text not null check(length(title) between 1 and 200), due date, owner int references members, author int references members,
 done timestamptz, created timestamptz not null default now());
create index if not exists tasks_open on tasks(org,due) where done is null;
do $$declare t text; begin
 foreach t in array array['contacts','deals','deal_activity','tasks'] loop
  execute format('alter table %I enable row level security',t);
  execute format('revoke all on %I from public',t);
  execute format('drop policy if exists sales_scope on %I',t);
  execute format('create policy sales_scope on %I to growth_runtime using(org=tenant_id() and actor_role() in (''owner'',''sales'')) with check(org=tenant_id() and actor_role() in (''owner'',''sales''))',t);
 end loop;
end$$;
grant select,insert(org,name,company,email,phone,tags,source),update(name,company,email,phone,tags,updated) on contacts to growth_runtime;
grant select,insert(org,contact,title,value,priority,owner,tags,source),update(title,value,stage,priority,owner,tags,lost_reason,version,updated,closed) on deals to growth_runtime;
grant select,insert(org,deal,actor,kind,body) on deal_activity to growth_runtime;
grant select,insert(org,deal,title,due,owner,author),update(title,due,owner,done) on tasks to growth_runtime;
grant usage on sequence contacts_id_seq,deals_id_seq,deal_activity_id_seq,tasks_id_seq to growth_runtime;
-- Colleagues only. The members table itself still shows each person only their own row.
create or replace function team_members() returns table(id int,email text,role text) language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select m.id,m.email,m.role from members m where m.org=tenant_id() and not m.disabled and actor_role() in ('owner','sales') order by m.id$$;
revoke all on function team_members() from public;
grant execute on function team_members() to growth_runtime;
create or replace function guard_deal() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 -- A colleague who left keeps old deals. Only a new assignment needs an active colleague.
 if new.owner is not null and (tg_op='INSERT' or new.owner is distinct from old.owner) and not exists(select from members where id=new.owner and org=new.org and not disabled) then
  raise exception 'Owner must be an active colleague' using errcode='23514'; end if;
 -- The stage rules apply to people. Quotations and orders move deals through their own triggers, one level deeper.
 if tg_op='UPDATE' and pg_trigger_depth()=1 and old.stage='won' and new.stage<>'won' and exists(select from orders where quote=new.quote) then raise exception 'A deal with an order cannot move' using errcode='23514'; end if;
 if tg_op='UPDATE' and pg_trigger_depth()=1 and old.stage='lost' and new.stage not in ('lost','contacted') then raise exception 'Reopen a lost deal as contacted' using errcode='23514'; end if;
 new.closed:=case when new.stage in ('won','lost') then coalesce(case when tg_op='UPDATE' then old.closed end,now()) end;
 new.updated:=now();
 return new;
end$$;
create or replace function log_deal() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_op='INSERT' then insert into deal_activity(org,deal,actor,kind,body) values(new.org,new.id,session_user_id(),'created',new.source);
 else
  if new.stage<>old.stage then insert into deal_activity(org,deal,actor,kind,body) values(new.org,new.id,session_user_id(),'stage',old.stage||' to '||new.stage||coalesce(': '||new.lost_reason,'')); end if;
  if new.owner is distinct from old.owner then insert into deal_activity(org,deal,actor,kind,body) values(new.org,new.id,session_user_id(),'owner',coalesce((select email from members where id=new.owner),'Unassigned')); end if;
 end if;
 return null;
end$$;
drop trigger if exists guard_deal on deals; create trigger guard_deal before insert or update on deals for each row execute function guard_deal();
drop trigger if exists log_deal on deals; create trigger log_deal after insert or update on deals for each row execute function log_deal();
create or replace function guard_task() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if new.owner is not null and not exists(select from members where id=new.owner and org=new.org and not disabled) then
  raise exception 'Owner must be an active colleague' using errcode='23514'; end if;
 return new;
end$$;
drop trigger if exists guard_task on tasks; create trigger guard_task before insert or update of owner on tasks for each row execute function guard_task();

create or replace function crm_partner(supplier int,buyer int,mail text,origin text) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare who int; begin
 select id into who from contacts where org=supplier and (partner=buyer or lower(email)=lower(mail)
  -- Only an address that this buyer shared with this supplier can match. A guess stays unanswered.
  or (partner is null and lower(email) in (select lower(m.email) from leads d join listings l on l.id=d.listing join members m on m.id=d.contact
   where d.buyer=crm_partner.buyer and l.org=supplier and d.consent_at is not null))) order by partner nulls last,id limit 1;
 if who is null then
  insert into contacts(org,name,company,email,source,partner) select supplier,name,name,mail,origin,id from organizations where id=buyer returning id into who;
 else
  update contacts set partner=buyer where id=who and partner is null;
  update contacts set email=coalesce(email,mail) where id=who and not exists(select from contacts c where c.org=supplier and c.id<>who and lower(c.email)=lower(mail)); end if;
 return who;
end$$;
revoke all on function crm_partner(int,int,text,text) from public;
create or replace function crm_feed() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare l listings%rowtype; r requests%rowtype; begin
 if tg_table_name='leads' and tg_op='INSERT' then
  select * into l from listings where id=new.listing;
  insert into deals(org,contact,lead,title,source) values(l.org,
   crm_partner(l.org,new.buyer,(select email from members where id=new.contact and new.consent_at is not null),'inquiry'),new.id,l.title,
   case when new.campaign is not null then 'campaign' when l.category='SaaS' then 'demo' else 'inquiry' end) on conflict do nothing;
 elsif tg_table_name='leads' then
  if new.qualified and not old.qualified then update deals set stage='qualified',version=version+1 where lead=new.id and stage in ('new','contacted'); end if;
 elsif tg_table_name='quotes' then
  if tg_op='INSERT' then
   select * into r from requests where id=new.request;
   insert into deals(org,contact,quote,title,value,stage,source) values(new.supplier,crm_partner(new.supplier,r.buyer,null,'rfq'),new.id,r.title,new.total,'quoted','rfq') on conflict do nothing;
  else update deals set value=new.total,stage=case when stage in ('won','lost') then stage else 'negotiation' end,version=version+1 where quote=new.id; end if;
 else
  update deals set stage='won',lost_reason=null,version=version+1 where quote=new.quote and stage<>'won';
  update deals d set stage='lost',lost_reason='Buyer accepted another quotation',version=version+1 from quotes q
   where d.quote=q.id and q.request=new.request and q.id<>new.quote and d.stage not in ('won','lost');
 end if;
 return null;
end$$;
drop trigger if exists crm_lead on leads; create trigger crm_lead after insert or update of qualified on leads for each row execute function crm_feed();
drop trigger if exists crm_quote on quotes; create trigger crm_quote after insert or update of revision on quotes for each row execute function crm_feed();
drop trigger if exists crm_order on orders; create trigger crm_order after insert on orders for each row execute function crm_feed();
-- Existing inquiries and stages move once. The old table stays readable for rollback, and nothing writes to it.
insert into deals(org,contact,lead,title,source,stage,lost_reason)
 select l.org,crm_partner(l.org,d.buyer,case when d.consent_at is not null then m.email end,'inquiry'),d.id,l.title,case when d.campaign is not null then 'campaign' when l.category='SaaS' then 'demo' else 'inquiry' end,
  coalesce(nullif(t.stage,'new'),case when d.qualified then 'qualified' else 'new' end),case when t.stage='lost' then 'Reason not recorded' end
 from leads d join listings l on l.id=d.listing join members m on m.id=d.contact left join lead_tracking t on t.lead=d.id
 where not exists(select from deals x where x.lead=d.id);
insert into deal_activity(org,deal,kind,body,at) select x.org,x.id,'note',t.note,t.updated from lead_tracking t join deals x on x.lead=t.lead
 where t.note<>'' and not exists(select from deal_activity a where a.deal=x.id and a.kind='note');
revoke insert,update on lead_tracking from growth_runtime;
revoke all on function guard_deal(),log_deal(),guard_task(),crm_feed() from public;
commit;
