begin;
set local search_path=growth;
-- Notices carry one sentence and a target such as "request:12". The list holds every kind that any module uses.
alter table notifications add column if not exists body text;
alter table notifications add column if not exists target text;
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check(kind in
 ('inquiry','quote','order','message','guidance','request','verification','team','billing','campaign','security'));
create or replace function tell_org(who int,what text,about text,sentence text,link text) returns void language sql security definer set search_path=pg_catalog,growth,pg_temp as
 $$insert into notifications(org,kind,subject,body,target) select who,what,left(about,300),left(sentence,500),link
  -- The same unread sentence about one record adds nothing the second time, so nobody can fill a list with it.
  where link !~ '^[a-z]+:[0-9]+$' is not false or not exists(select from (select n.body,n.subject,n.read from notifications n where n.org=who and n.kind=what and n.target is not distinct from link order by n.id desc limit 1) last
   where last.read is null and last.body=left(sentence,500) and last.subject=left(about,300))$$;
revoke all on function tell_org(int,text,text,text,text) from public;

-- Requests carry a specification. An edit after the first quotation keeps the earlier text.
create or replace function valid_specs(j jsonb) returns boolean language sql immutable set search_path=pg_catalog,growth,pg_temp as
 $$select case when valid_attributes(j) then jsonb_array_length(j)<=10 else false end$$;
revoke all on function valid_specs(jsonb) from public;
grant execute on function valid_specs(jsonb) to growth_runtime;
alter table requests add column if not exists category text check(category in ('Physical','Digital','SaaS','Service'));
alter table requests add column if not exists city text check(length(city) between 1 and 60);
alter table requests add column if not exists needed date;
alter table requests add column if not exists specs jsonb not null default '[]' check(valid_specs(specs));
alter table requests add column if not exists notes text check(length(notes) between 1 and 1000);
alter table requests add column if not exists revision int not null default 1;
alter table requests add column if not exists version int not null default 1;
alter table requests add column if not exists reason text check(length(reason) between 1 and 300);
alter table requests drop constraint if exists requests_status;
alter table requests add constraint requests_status check(status in ('open','ordered','cancelled') and (status='cancelled')=(reason is not null));
grant update(title,qty,category,city,needed,specs,notes,expires,reason) on requests to growth_runtime;
-- An offer that starts from an inquiry stays between the buyer and that supplier.
alter table requests add column if not exists lead int references leads;
alter table requests add column if not exists private_to int references organizations;
create index if not exists requests_lead on requests(lead) where lead is not null;
drop policy if exists request_read on requests;
create policy request_read on requests for select using(buyer=tenant_id() or (actor_role() in ('owner','sales') and
 ((status='open' and expires>now() and coalesce(private_to,tenant_id())=tenant_id()) or participated(id))));
create or replace function lock_request(r int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 perform id from requests where id=r and status='open' and expires>clock_timestamp() and actor_role() in ('sales','owner') and coalesce(private_to,tenant_id())=tenant_id() for update;
 return found;
end$$;
create table if not exists request_revisions(
 request int not null references requests, revision int not null, title text not null, qty int not null, category text, city text, needed date,
 specs jsonb not null, notes text, replaced timestamptz not null default clock_timestamp(), primary key(request,revision));

-- Quotations. After a rejection the supplier has one more revision, which sets final.
alter table quotes add column if not exists lead_days int check(lead_days between 0 and 365);
alter table quotes add column if not exists minimum int check(minimum>0);
alter table quotes add column if not exists note text check(length(note) between 1 and 500);
alter table quotes add column if not exists request_revision int not null default 1;
alter table quotes add column if not exists status text not null default 'active' check(status in ('active','rejected','accepted','closed','withdrawn'));
alter table quotes add column if not exists reason text check(length(reason) between 1 and 300);
alter table quotes add column if not exists final boolean not null default false;
grant update(lead_days,minimum,note,request_revision) on quotes to growth_runtime;
alter table quote_revisions add column if not exists lead_days int;
alter table quote_revisions add column if not exists minimum int;
alter table quote_revisions add column if not exists note text;
alter table quote_revisions add column if not exists request_revision int not null default 1;
-- The trigger below writes the history, so no application role needs to.
revoke insert on quote_revisions from growth_runtime;

create table if not exists request_invites(
 request int not null references requests, supplier int not null references organizations, listing int references listings,
 created timestamptz not null default now(), primary key(request,supplier));
create index if not exists request_invites_supplier on request_invites(supplier);
create table if not exists request_declines(
 request int not null references requests, supplier int not null references organizations, reason text check(length(reason) between 1 and 300),
 created timestamptz not null default now(), primary key(request,supplier));

-- Orders. The accepted terms are a separate record that nothing can change.
alter table orders add column if not exists status text not null default 'placed' check(status in ('placed','confirmed','dispatched','delivered','closed','cancelled'));
alter table orders add column if not exists cancel_by int references organizations;
alter table orders add column if not exists cancel_reason text check(length(cancel_reason) between 1 and 300);
alter table orders drop constraint if exists orders_cancel;
alter table orders add constraint orders_cancel check((cancel_by is null)=(cancel_reason is null) and (status<>'cancelled' or cancel_by is not null));
create table if not exists order_terms(
 order_id int primary key references orders, title text not null, quantity int not null, total int not null, freight int not null, terms text not null,
 lead_days int, minimum int, note text, revision int not null, request_revision int not null, buyer_name text not null, supplier_name text not null,
 category text, city text, needed date, specs jsonb not null, request_notes text, recorded timestamptz not null default clock_timestamp());
create table if not exists order_history(
 id bigserial primary key, order_id int not null references orders, org int not null references organizations, actor int references members,
 action text not null check(action in ('placed','confirmed','dispatched','delivered','closed','cancel_requested','cancel_refused','cancelled','problem')),
 note text check(length(note) between 1 and 1000), at timestamptz not null default clock_timestamp());
create index if not exists order_history_order on order_history(order_id,id);
create or replace function keep_row() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as
 $$begin raise exception 'This record cannot change' using errcode='42501'; end$$;
revoke all on function keep_row() from public;
do $$declare t text; begin
 foreach t in array array['order_terms','order_history'] loop
  execute format('drop trigger if exists keep_row on %I',t);
  execute format('create trigger keep_row before update or delete on %I for each row execute function keep_row()',t);
  execute format('drop trigger if exists keep_table on %I',t);
  execute format('create trigger keep_table before truncate on %I for each statement execute function keep_row()',t);
 end loop;
end$$;

-- Which side of this order is the caller on? Null for everybody else.
create or replace function order_side(o int) returns text language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select case when r.buyer=tenant_id() and actor_role()='buyer' then 'buyer' when q.supplier=tenant_id() and actor_role() in ('owner','sales') then 'supplier' end
  from orders p join requests r on r.id=p.request join quotes q on q.id=p.quote where p.id=o$$;
revoke all on function order_side(int) from public;
grant execute on function order_side(int) to growth_runtime;

create table if not exists viewed_products(
 org int not null references organizations, listing int not null references listings on delete cascade, at timestamptz not null default clock_timestamp(), primary key(org,listing));
do $$declare t text; begin
 foreach t in array array['request_revisions','request_invites','request_declines','order_terms','order_history','viewed_products'] loop
  execute format('alter table %I enable row level security',t);
  execute format('revoke all on %I from public,growth_runtime',t);
  execute format('grant select on %I to growth_runtime',t);
  execute format('drop policy if exists procurement_read on %I',t);
 end loop;
end$$;
create policy procurement_read on request_revisions for select to growth_runtime using(owns_request(request) or (participated(request) and actor_role() in ('owner','sales')));
create policy procurement_read on request_invites for select to growth_runtime using(owns_request(request) or (supplier=tenant_id() and actor_role() in ('owner','sales')));
create policy procurement_read on request_declines for select to growth_runtime using((owns_request(request) and exists(select from request_invites i where i.request=request_declines.request and i.supplier=request_declines.supplier)) or (supplier=tenant_id() and actor_role() in ('owner','sales')));
create policy procurement_read on order_terms for select to growth_runtime using(order_side(order_id) is not null);
create policy procurement_read on order_history for select to growth_runtime using(order_side(order_id) is not null);
create policy procurement_read on viewed_products to growth_runtime using(org=tenant_id() and actor_role()='buyer')
 with check(org=tenant_id() and actor_role()='buyer' and exists(select from catalog c where c.id=listing));
grant insert(org,listing),update(at),delete on viewed_products to growth_runtime;

create or replace function guard_request() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare edited boolean:=(new.title,new.qty,new.category,new.city,new.needed,new.specs,new.notes) is distinct from (old.title,old.qty,old.category,old.city,old.needed,old.specs,old.notes);
begin
 new.revision:=old.revision; new.version:=old.version;
 if new.status<>old.status and old.status<>'open' then raise exception 'This request is closed' using errcode='23514'; end if;
 if edited or (new.expires<>old.expires and coalesce(actor_role(),'')<>'') then
  if old.status<>'open' or new.status<>'open' or old.expires<=clock_timestamp() then raise exception 'This request is closed' using errcode='23514'; end if;
  new.version:=old.version+1;
 end if;
 if edited and exists(select from quotes where request=old.id) then
  insert into request_revisions(request,revision,title,qty,category,city,needed,specs,notes)
   values(old.id,old.revision,old.title,old.qty,old.category,old.city,old.needed,old.specs,old.notes);
  new.revision:=old.revision+1;
 end if;
 return new;
end$$;
create or replace function follow_request() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_op='INSERT' then
  if new.status='open' and new.private_to is null then
   perform tell_org(m.supplier,'request',new.title,'A new request matches your products.','request:'||new.id)
    from (select * from match_requests(new.id,null) order by score desc,supplier limit 500) m;
  end if;
 elsif new.revision<>old.revision then
  update quotes set final=false where request=new.id and final;
  perform tell_org(supplier,'request',new.title,'The buyer changed this request. Confirm or revise your quotation.','request:'||new.id) from quotes where request=new.id;
 elsif new.status='cancelled' and old.status='open' then
  perform tell_org(s,'request',new.title,'The buyer cancelled this request: '||new.reason,'request:'||new.id)
   from (select supplier s from quotes where request=new.id union select supplier from request_invites where request=new.id) x;
  update quotes set status='closed',reason=left('Buyer cancelled the request: '||new.reason,300) where request=new.id and status in ('active','rejected');
 end if;
 return null;
end$$;

create or replace function guard_quote() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare r requests%rowtype; app boolean:=coalesce(actor_role(),'') in ('owner','sales'); begin
 -- A buyer reaches this table only through the functions below.
 if tg_op='UPDATE' and not app then return new; end if;
 select * into r from requests where id=new.request for update;
 if app and (r.status<>'open' or r.expires<=clock_timestamp()) then raise exception 'This request is closed' using errcode='23514'; end if;
 if app and (r.private_to<>new.supplier or not exists(select from directory where id=r.buyer)) then raise exception 'This buyer is not available' using errcode='23514'; end if;
 if tg_op='INSERT' then
  new.status:='active'; new.reason:=null; new.final:=false; new.revision:=1; new.request_revision:=r.revision;
  delete from request_declines where request=new.request and supplier=new.supplier;
  return new;
 end if;
 if new.revision=old.revision+1 and old.status in ('active','rejected','withdrawn') then
  if old.final then raise exception 'You already sent the one revision that is allowed after a rejection' using errcode='23514'; end if;
  insert into quote_revisions(quote,revision,total,freight,terms,expires,lead_days,minimum,note,request_revision)
   values(old.id,old.revision,old.total,old.freight,old.terms,old.expires,old.lead_days,old.minimum,old.note,old.request_revision);
  new.final:=old.status='rejected'; new.status:='active'; new.reason:=null; new.request_revision:=r.revision;
  return new;
 end if;
 -- No application role can write the status, so this comes from withdraw_quote.
 if old.status='active' and new.status='withdrawn' and new.revision=old.revision then return new; end if;
 -- A confirmation accepts the changed request without changing the offer.
 if old.status='active' and old.request_revision<r.revision and new.request_revision=r.revision and old.expires>clock_timestamp()
  and (new.revision,new.total,new.freight,new.terms,new.expires,new.lead_days,new.minimum,new.note) is not distinct from
      (old.revision,old.total,old.freight,old.terms,old.expires,old.lead_days,old.minimum,old.note) then return new; end if;
 raise exception 'Unavailable or already updated. Refresh and retry.' using errcode='23514';
end$$;
create or replace function follow_quote() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare r requests%rowtype; begin
 select * into r from requests where id=new.request;
 if new.status in ('rejected','closed','withdrawn') and new.status<>old.status then
  update deals set stage='lost',lost_reason=left(case new.status when 'rejected' then 'Buyer rejected the quotation: '||new.reason when 'withdrawn' then 'You withdrew the quotation'||coalesce(': '||new.reason,'') else new.reason end,300),version=version+1
   where quote=new.id and stage not in ('won','lost');
  if new.status='rejected' then
   perform tell_org(new.supplier,'quote',r.title,'The buyer rejected your quotation: '||new.reason||case when new.final then '' else ' You can revise it once.' end,'request:'||r.id);
  elsif new.status='withdrawn' then perform tell_org(r.buyer,'quote',r.title,'A supplier withdrew its quotation.'||coalesce(' '||new.reason,''),'request:'||r.id);
  elsif r.status='ordered' and old.status<>'withdrawn' then perform tell_org(new.supplier,'quote',r.title,'The buyer accepted another quotation.','request:'||r.id); end if;
 elsif old.status in ('rejected','withdrawn') and new.status='active' then
  -- A lost deal reopens as contacted first. That is the rule of the pipeline.
  update deals set stage='contacted',lost_reason=null where quote=new.id and stage='lost' and (lost_reason like 'Buyer rejected the quotation:%' or lost_reason like 'You withdrew the quotation%');
  if found then update deals set stage='negotiation',version=version+1 where quote=new.id; end if;
 elsif new.revision=old.revision and new.request_revision<>old.request_revision then
  perform tell_org(r.buyer,'quote',r.title,'A supplier confirmed the quotation for your changed request.','request:'||r.id);
 end if;
 return null;
end$$;

create or replace function guard_order() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare q quotes%rowtype; current_revision int; begin
 select revision into current_revision from requests where id=new.request for update;
 select * into q from quotes where id=new.quote and request=new.request;
 if q.status is distinct from 'active' then raise exception 'This quotation is no longer open' using errcode='23514'; end if;
 if q.request_revision<>current_revision then raise exception 'The request changed after this quotation. The supplier must confirm or revise it first.' using errcode='23514'; end if;
 if q.expires<=clock_timestamp() then raise exception 'This quotation expired' using errcode='23514'; end if;
 if not exists(select from directory where id=q.supplier) then raise exception 'This supplier is not available' using errcode='23514'; end if;
 new.status:='placed'; new.cancel_by:=null; new.cancel_reason:=null;
 return new;
end$$;
create or replace function record_terms(o int) returns void language sql security definer set search_path=pg_catalog,growth,pg_temp as $$
 insert into order_terms(order_id,title,quantity,total,freight,terms,lead_days,minimum,note,revision,request_revision,buyer_name,supplier_name,category,city,needed,specs,request_notes)
 select p.id,r.title,r.qty,q.total,q.freight,q.terms,q.lead_days,q.minimum,q.note,q.revision,q.request_revision,b.name,s.name,r.category,r.city,r.needed,r.specs,r.notes
 from orders p join requests r on r.id=p.request join quotes q on q.id=p.quote join organizations b on b.id=r.buyer join organizations s on s.id=q.supplier where p.id=o
 on conflict do nothing$$;
create or replace function follow_order() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_op='INSERT' then
  perform record_terms(new.id);
  insert into order_history(order_id,org,actor,action) select new.id,buyer,session_user_id(),'placed' from requests where id=new.request;
  update quotes set status='accepted' where id=new.quote;
  update quotes set status='closed',reason='Buyer accepted another quotation' where request=new.request and id<>new.quote and status in ('active','rejected');
 elsif new.status='cancelled' and old.status<>'cancelled' then
  update deals d set stage='lost',version=version+1,lost_reason=left('Order cancelled by the '||case when new.cancel_by=q.supplier then 'supplier' else 'buyer' end||': '||new.cancel_reason,300)
   from quotes q where q.id=new.quote and d.quote=q.id and d.stage<>'lost';
 end if;
 return null;
end$$;
-- Deterministic matching. Every row says why it matches, and only published products count.
create or replace function match_requests(only_request int,only_supplier int) returns table(request int,supplier int,listing int,reasons text[],score int)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
 with wanted as materialized (
  select r.id,r.category,r.city,r.qty,nullif((select string_agg(''''||replace(replace(w,'\','\\'),'''','''''')||'''','|')
    from unnest(tsvector_to_array(to_tsvector('english',r.title))) w where w !~ '^[0-9.,-]+$'),'')::tsquery words
  from requests r where r.private_to is null and (r.id=only_request or (only_request is null and r.status='open' and r.expires>now())) order by r.id desc limit 200),
 offered as materialized (
  select c.id,c.org,c.category,c.minimum,d.city,to_tsvector('english',c.title) words from catalog c join directory d on d.id=c.org where only_supplier is null or c.org=only_supplier),
 pairs as (
  select w.id request,o.org,o.id listing,coalesce(o.category=w.category,false) kind,coalesce(o.words@@w.words,false) named,o.minimum<=w.qty fits,coalesce(lower(o.city)=lower(w.city),false) near
  from wanted w cross join offered o),
 best as (
  select distinct on (p.request,p.org) p.*,p.named::int*4+p.kind::int*2+p.fits::int*2+p.near::int points from pairs p
  where p.named or (p.kind and p.fits) order by p.request,p.org,points desc,p.listing)
 select b.request,b.org,b.listing,array_remove(array[case when named then 'words' end,case when kind then 'category' end,case when fits then 'minimum' end,
   case when near then 'city' end,case when s.average>=4 then 'rating' end],null),b.points+(coalesce(s.average,0)>=4)::int
 from best b cross join lateral supplier_score(b.org) s$$;
create or replace function request_matches(r int) returns table(supplier int,name text,city text,rating numeric,ratings int,listing int,title text,reasons text[],invited boolean)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
 select m.supplier,d.name,d.city,s.average,s.total,m.listing,c.title,m.reasons,exists(select from request_invites i where i.request=r and i.supplier=m.supplier)
 from match_requests(r,null) m join directory d on d.id=m.supplier join catalog c on c.id=m.listing cross join lateral supplier_score(m.supplier) s
 where owns_request(r) and actor_role()='buyer' order by m.score desc,s.average desc nulls last,m.supplier limit 20$$;
create or replace function my_matches() returns table(request int,listing int,reasons text[],score int)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select m.request,m.listing,m.reasons,m.score from match_requests(null,tenant_id()) m where tenant_id() is not null and actor_role() in ('owner','sales')$$;

create or replace function invite_suppliers(r int,wanted int[],item int) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare topic text; seller int; s int; added int:=0; begin
 if actor_role() is distinct from 'buyer' or not owns_request(r) then return null; end if;
 select title into topic from requests where id=r and status='open' and private_to is null and expires>clock_timestamp() for update;
 if not found then raise exception 'This request is closed' using errcode='23514'; end if;
 if item is not null then
  select org into seller from catalog where id=item;
  if seller is null then raise exception 'This product is no longer published' using errcode='23514'; end if;
 end if;
 for s in select distinct x from unnest(wanted||seller) x where x is not null order by x loop
  if not exists(select from organizations where id=s and kind='supplier' and status='verified') then
   raise exception 'Choose verified suppliers only' using errcode='23514'; end if;
  insert into request_invites(request,supplier,listing) values(r,s,case when s=seller then item end) on conflict do nothing;
  if found then
   added:=added+1;
   -- One notice for each supplier, even when the request also matches its products.
   update notifications set body='A buyer invites you to quote.' where org=s and kind='request' and target='request:'||r and read is null;
   if not found then perform tell_org(s,'request',topic,'A buyer invites you to quote.','request:'||r); end if;
  end if;
 end loop;
 if (select count(*) from request_invites where request=r)>10 then raise exception 'Invite up to 10 suppliers' using errcode='23514'; end if;
 return added;
end$$;
create or replace function decline_request(r int,why text) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare q requests%rowtype; begin
 if coalesce(actor_role(),'') not in ('owner','sales') then return null; end if;
 select * into q from requests where id=r and status='open' and private_to is null and expires>clock_timestamp() for update;
 if not found then return null; end if;
 if exists(select from quotes where request=r and supplier=tenant_id()) then raise exception 'You already sent a quotation' using errcode='23514'; end if;
 insert into request_declines(request,supplier,reason) values(r,tenant_id(),why) on conflict do nothing;
 if found and exists(select from request_invites where request=r and supplier=tenant_id()) then
  perform tell_org(q.buyer,'request',q.title,(select name from organizations where id=tenant_id())||' will not quote.','request:'||r); end if;
 return true;
end$$;
create or replace function reject_quote(i int,seen int,why text) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if actor_role() is distinct from 'buyer' then return false; end if;
 -- The request row is the lock that every quotation step takes first.
 perform 1 from requests r where r.id=(select request from quotes where id=i) and r.buyer=tenant_id() and r.status='open' and r.expires>clock_timestamp() for update;
 if not found then return false; end if;
 update quotes set status='rejected',reason=why where id=i and status='active' and revision=seen;
 return found;
end$$;

create or replace function withdraw_quote(r int,why text) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare i int; begin
 if not lock_request(r) then return null; end if;
 update quotes set status='withdrawn',reason=why where request=r and supplier=tenant_id() and status='active' returning id into i;
 return i;
end$$;
-- The supplier writes the request for the buyer, because the need is already in the inquiry.
create or replace function request_from_lead(l int,amount int,topic text,days int) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare d leads%rowtype; item listings%rowtype; made int; begin
 select x.* into d from leads x where x.id=l for update;
 select * into item from listings where id=d.listing and org=tenant_id();
 if item.id is null or coalesce(actor_role(),'') not in ('owner','sales') then return null; end if;
 -- A second private request would go around the rule of one revision after a rejection.
 if exists(select from requests r where r.lead=l and r.status='open' and r.expires>now()) then
  raise exception 'Your quotation for this inquiry is still open. Revise it instead.' using errcode='23514'; end if;
 insert into requests(buyer,title,qty,category,notes,expires,lead,private_to) values(d.buyer,coalesce(topic,item.title),amount,item.category,d.note,now()+days*interval '1 day',l,item.org) returning id into made;
 return made;
end$$;
-- The open deal of the inquiry carries the quotation. The name puts this trigger before crm_quote, which then finds the deal.
create or replace function claim_deal() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 update deals d set quote=new.id,value=new.total,stage=case when d.stage in ('new','contacted','qualified') then 'quoted' else d.stage end,version=d.version+1
  from requests r where r.id=new.request and r.lead=d.lead and r.lead is not null and d.org=new.supplier and d.quote is null and d.stage not in ('won','lost');
 return null;
end$$;

-- One function moves an order, so each side can take only its own steps.
create or replace function order_step(o int,step text,why text) returns text language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare side text:=order_side(o); p orders%rowtype; topic text; other int; moved text; action text; sentence text; begin
 if side is null or not exists(select from directory where id=tenant_id()) then return null; end if;
 select * into p from orders where id=o for update;
 select t.title,case side when 'buyer' then q.supplier else r.buyer end into topic,other from orders x join requests r on r.id=x.request join quotes q on q.id=x.quote join order_terms t on t.order_id=x.id where x.id=o;
 if step in ('confirm','dispatch','deliver','close') then
  if (side='supplier')<>(step in ('confirm','dispatch')) then raise exception 'Access denied' using errcode='42501'; end if;
  if p.cancel_by is not null and p.status<>'cancelled' then raise exception 'Answer the cancellation request first' using errcode='23514'; end if;
  moved:=case when step='confirm' and p.status='placed' then 'confirmed' when step='dispatch' and p.status='confirmed' then 'dispatched'
   when step='deliver' and p.status='dispatched' then 'delivered' when step='close' and p.status='delivered' then 'closed' end;
  if moved is null then raise exception 'This step does not follow the order status. Refresh and retry.' using errcode='23514'; end if;
  update orders set status=moved where id=o; action:=moved;
  sentence:=case step when 'confirm' then 'The supplier confirmed the order.' when 'dispatch' then 'The supplier dispatched the order.'
   when 'deliver' then 'The buyer confirmed the delivery.' else 'The buyer closed the order.' end;
 elsif step='cancel' then
  if p.status not in ('placed','confirmed') then raise exception 'Only an order that is not dispatched can be cancelled' using errcode='23514'; end if;
  if p.cancel_by is not null then raise exception 'A cancellation request is already open' using errcode='23514'; end if;
  if why is null then raise exception 'Give a reason' using errcode='23514'; end if;
  action:=case p.status when 'placed' then 'cancelled' else 'cancel_requested' end;
  update orders set cancel_by=tenant_id(),cancel_reason=why,status=case when action='cancelled' then action else status end where id=o;
  sentence:=case action when 'cancelled' then 'The '||side||' cancelled the order: ' else 'The '||side||' asks to cancel the order: ' end||why;
 elsif step in ('agree','refuse') then
  if p.status<>'confirmed' or p.cancel_by is null then raise exception 'No cancellation request is open' using errcode='23514'; end if;
  if step='agree' and p.cancel_by=tenant_id() then raise exception 'The other business must agree' using errcode='23514'; end if;
  if step='agree' then update orders set status='cancelled' where id=o; action:='cancelled'; why:=p.cancel_reason; sentence:='The '||side||' agreed to cancel the order.';
  else action:='cancel_refused'; sentence:=case when p.cancel_by=tenant_id() then 'The '||side||' withdrew the cancellation request.' else 'The '||side||' did not agree to cancel the order.' end;
   update orders set cancel_by=null,cancel_reason=null where id=o; end if;
 elsif step='problem' then
  if p.status in ('closed','cancelled') then raise exception 'This order is closed' using errcode='23514'; end if;
  if why is null then raise exception 'Describe the problem' using errcode='23514'; end if;
  action:='problem'; sentence:='The '||side||' reports a problem: '||why;
 else return null; end if;
 insert into order_history(order_id,org,actor,action,note) values(o,tenant_id(),session_user_id(),action,why);
 perform tell_org(other,'order',topic,sentence,'order:'||o);
 return (select status from orders where id=o);
end$$;
-- Each side sees the business behind a step. The person is visible to colleagues only.
create or replace function order_log(o int) returns table(action text,note text,at timestamptz,name text,mine boolean,person text)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select h.action,h.note,h.at,g.name,h.org=tenant_id(),case when h.org=tenant_id() then m.email end
  from order_history h join organizations g on g.id=h.org left join members m on m.id=h.actor where h.order_id=o and order_side(o) is not null order by h.id$$;
revoke all on function guard_request(),follow_request(),guard_quote(),follow_quote(),guard_order(),follow_order(),record_terms(int),match_requests(int,int),
 request_matches(int),my_matches(),invite_suppliers(int,int[],int),decline_request(int,text),reject_quote(int,int,text),withdraw_quote(int,text),request_from_lead(int,int,text,int),claim_deal(),order_step(int,text,text),order_log(int) from public;
grant execute on function request_matches(int),my_matches(),invite_suppliers(int,int[],int),decline_request(int,text),reject_quote(int,int,text),withdraw_quote(int,text),request_from_lead(int,int,text,int),order_step(int,text,text),order_log(int) to growth_runtime;

-- A business that someone traded with stays readable after a suspension. Everybody else sees verified businesses only.
create or replace view partners as
 select o.id,o.name,o.city,o.status='suspended' suspended from organizations o where o.status='verified' or o.id=tenant_id() or (o.status='suspended' and (
  exists(select from quotes q join requests r on r.id=q.request where (r.buyer=tenant_id() and q.supplier=o.id) or (q.supplier=tenant_id() and r.buyer=o.id))
  or exists(select from leads d join listings l on l.id=d.listing where (d.buyer=tenant_id() and l.org=o.id) or (l.org=tenant_id() and d.buyer=o.id))));
revoke all on partners from public;
grant select on partners to growth_runtime;
-- A rating needs a delivered order. A second need on the same product continues the open conversation.
create or replace function guard_rating() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not exists(select from orders where id=new.order_id and status in ('delivered','closed')) then raise exception 'Confirm the delivery first. Then you can rate the supplier.' using errcode='23514'; end if;
 return new;
end$$;
revoke all on function guard_rating() from public;
drop trigger if exists guard_rating on supplier_ratings; create trigger guard_rating before insert on supplier_ratings for each row execute function guard_rating();

-- Existing records. Each statement changes nothing the second time.
update quotes q set status=case when p.quote=q.id then 'accepted' else 'closed' end,reason=case when p.quote<>q.id then 'Buyer accepted another quotation' end
 from orders p where p.request=q.request and q.status='active';
select record_terms(id) from orders where not exists(select from order_terms where order_id=orders.id);
insert into order_history(order_id,org,action,at) select p.id,r.buyer,'placed',p.created from orders p join requests r on r.id=p.request
 where not exists(select from order_history h where h.order_id=p.id);

-- Notices of 016 and 020 now say what happened and where to look.
create or replace function notify_org() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_table_name='leads' then
  perform tell_org(l.org,'inquiry',l.title,'A buyer sent an inquiry.','lead:'||new.id) from listings l where l.id=new.listing;
 elsif tg_table_name='quotes' then
  perform tell_org(r.buyer,'quote',r.title,case when tg_op='INSERT' then 'A supplier sent a quotation.' else 'A supplier revised the quotation.' end,'request:'||r.id) from requests r where r.id=new.request;
 else
  perform tell_org(q.supplier,'order',r.title,'The buyer accepted your quotation. Confirm the order.','order:'||new.id) from quotes q join requests r on r.id=q.request where q.id=new.quote;
 end if;
 return new;
end$$;
revoke all on function notify_org() from public;
drop trigger if exists guard_request on requests; create trigger guard_request before update on requests for each row execute function guard_request();
drop trigger if exists follow_request on requests; create trigger follow_request after insert or update on requests for each row execute function follow_request();
drop trigger if exists guard_quote on quotes; create trigger guard_quote before insert or update on quotes for each row execute function guard_quote();
drop trigger if exists claim_deal on quotes; create trigger claim_deal after insert on quotes for each row execute function claim_deal();
drop trigger if exists follow_quote on quotes; create trigger follow_quote after update on quotes for each row execute function follow_quote();
drop trigger if exists guard_order on orders; create trigger guard_order before insert on orders for each row execute function guard_order();
drop trigger if exists follow_order on orders; create trigger follow_order after insert or update on orders for each row execute function follow_order();
commit;
