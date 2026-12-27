begin;
set local search_path=growth;
-- Account recovery: reasons for staff decisions, authenticator reset, data export and closure.

-- 1. The audit trail gets a text: the command name of a refused request, or the reason of a decision.
alter table events add column if not exists detail text check(length(detail)<=300);

-- 2. Suspension. The owner reads the reason and keeps the records and the way out of a subscription.
alter table organizations add column if not exists suspension_reason text check(length(suspension_reason) between 1 and 300);
alter table organizations add column if not exists suspended_at timestamptz;
grant update(suspension_reason) on organizations to growth_runtime;
create or replace function guard_suspension() returns trigger language plpgsql set search_path=pg_catalog,growth,pg_temp as $$
begin
 if new.status='suspended' and old.status<>'suspended' then
  if new.suspension_reason is null and current_user='growth_runtime' then raise exception 'Give a reason for the suspension' using errcode='22023'; end if;
  new.suspended_at:=now();
 elsif new.status<>'suspended' then new.suspension_reason:=null; new.suspended_at:=null;
 elsif current_user='growth_runtime' and new.suspension_reason is distinct from old.suspension_reason then
  raise exception 'The reason cannot change' using errcode='42501';
 end if;
 return new;
end$$;
drop trigger if exists guard_suspension on organizations; create trigger guard_suspension before update on organizations for each row execute function guard_suspension();
-- actor_role() is 'pending' for this owner, so every other policy still refuses.
create or replace function suspended_owner() returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from members m join organizations o on o.id=m.org where m.id=session_user_id() and not m.disabled and m.role='owner' and o.status='suspended')$$;
revoke all on function guard_suspension(),suspended_owner() from public;
grant execute on function suspended_owner() to growth_runtime;
drop policy if exists suspended_read on provider_intents;
create policy suspended_read on provider_intents for select to growth_runtime using(org=tenant_id() and suspended_owner());
drop policy if exists suspended_read on provider_settlements;
create policy suspended_read on provider_settlements for select to growth_runtime using(suspended_owner() and exists(select from provider_intents i where i.id=intent and i.org=tenant_id()));
drop policy if exists suspended_read on provider_reviews;
create policy suspended_read on provider_reviews for select to growth_runtime using(org=tenant_id() and suspended_owner());
drop policy if exists suspended_cancel on provider_reviews;
create policy suspended_cancel on provider_reviews for insert to growth_runtime with check(org=tenant_id() and suspended_owner() and requester=session_user_id() and kind='cancellation'
 and exists(select from provider_intents i where i.id=intent and i.org=tenant_id() and i.state in ('ready','closed')));
-- Staff who review billing see the payment that a request is about.
drop policy if exists staff_read on provider_settlements;
create policy staff_read on provider_settlements for select to growth_runtime using((select staff_can('billing.read')));

-- 3. Hidden listings. held is set by 026.sql when staff hide a listing.
alter table listings add column if not exists hold_reason text check(length(hold_reason) between 1 and 300);
alter table listings add column if not exists hold_ticket int references tickets;
grant update(hold_reason) on listings to growth_runtime;
create or replace function guard_listing() returns trigger language plpgsql set search_path=pg_catalog,growth,pg_temp as $$
begin
 if current_user='growth_runtime' and old.org is distinct from tenant_id() then
  if to_jsonb(new)-'visible'-'hold_reason'<>to_jsonb(old)-'visible'-'hold_reason' or (new.visible and not old.held) then
   raise exception 'Staff can only hide a listing or show it again' using errcode='42501'; end if;
  if not new.visible and new.hold_reason is null then raise exception 'Give a reason for the supplier' using errcode='22023'; end if;
 elsif current_user='growth_runtime' and new.hold_reason is distinct from old.hold_reason then
  raise exception 'The reason cannot change' using errcode='42501';
 end if;
 if new.visible and old.held then new.hold_reason:=null; new.hold_ticket:=null; end if;
 return new;
end$$;
create or replace function listing_review_ask(i int,t int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not is_customer() or not exists(select from tickets where id=t and org=tenant_id()) then raise exception 'Access denied' using errcode='42501'; end if;
 update listings l set hold_ticket=t where l.id=i and l.org=tenant_id() and l.held and not l.visible and l.removed is null
  and not exists(select from tickets x where x.id=l.hold_ticket and x.status<>'closed');
 return found;
end$$;
create or replace function held_listings() returns table(id int,title text,business text,reason text,ticket int,request text,asked timestamptz)
 language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('listings.moderate') then raise exception 'Access denied' using errcode='42501'; end if;
 -- Products with an open review request come first, the oldest request on top.
 return query select l.id,l.title,o.name,l.hold_reason,t.id,(select m.body from ticket_messages m where m.ticket=t.id and not m.internal and not m.staff order by m.id desc limit 1),t.created
  from listings l join organizations o on o.id=l.org left join tickets t on t.id=l.hold_ticket and t.status<>'closed'
  where l.held and not l.visible and l.removed is null and o.status<>'closed' order by t.created nulls last,l.id desc limit 100;
end$$;
revoke all on function listing_review_ask(int,int),held_listings() from public;
grant execute on function listing_review_ask(int,int),held_listings() to growth_runtime;

-- 4. Closure. The owner asks. Two staff members close the business. Personal data goes in a second, separate approval.
create table if not exists closures(
 id serial primary key, org int not null references organizations, requester int not null references members, reason text not null check(length(reason) between 1 and 300),
 state text not null default 'requested' check(state in ('requested','withdrawn','declined','closed')), note text check(length(note) between 1 and 300),
 created timestamptz not null default now(), decided timestamptz, decider int references members, erased timestamptz,
 check((state='requested')=(decided is null)), check(erased is null or state='closed'));
create unique index if not exists closures_open on closures(org) where state='requested';
alter table closures enable row level security;
revoke all on closures from public,growth_runtime;
create or replace function account_owner() returns int language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select o.id from members m join organizations o on o.id=m.org where m.id=session_user_id() and not m.disabled and m.role in ('owner','buyer') and o.kind<>'platform'$$;
create or replace function billing_open(i int) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from provider_intents where org=i and state in ('queued','working','ready','uncertain') and coalesce(provider_status,'') not in ('cancelled','completed','expired'))$$;
create or replace function closure_request(why text) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare made int; begin
 if account_owner() is null then raise exception 'Only the owner can close the business' using errcode='42501'; end if;
 insert into closures(org,requester,reason) values(account_owner(),session_user_id(),why) on conflict do nothing returning id into made;
 if made is null then raise exception 'A closure request is already open' using errcode='23514'; end if;
 insert into events(actor,org,action,target,detail) values(session_user_id(),tenant_id(),'closure_requested',made,why);
 return made;
end$$;
create or replace function closure_withdraw() returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare gone int; begin
 if account_owner() is null then raise exception 'Only the owner can close the business' using errcode='42501'; end if;
 update closures set state='withdrawn',decided=now(),decider=session_user_id() where org=account_owner() and state='requested' returning id into gone;
 if gone is null then return false; end if;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'closure_withdrawn',gone);
 return true;
end$$;
create or replace function closure_decline(i int,remark text) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('accounts.suspend') then raise exception 'Access denied' using errcode='42501'; end if;
 update closures set state='declined',note=remark,decided=now(),decider=session_user_id() where id=i and state='requested';
 if not found then return false; end if;
 insert into events(actor,org,action,target,detail) values(session_user_id(),tenant_id(),'closure_declined',i,remark);
 return true;
end$$;
create or replace function closures_list() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('accounts.suspend') then raise exception 'Access denied' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (
  select c.id,c.org,o.name business,o.status,c.reason,c.state,c.created,c.decided,billing_open(c.org) billing_open,
   (select count(*) from orders p join quotes q on q.id=p.quote join requests r on r.id=p.request where c.org in (q.supplier,r.buyer)) orders,
   (select a.kind from approvals a where a.target=c.org and a.kind in ('close_business','erase_members') and a.state='pending' and a.expires>now() limit 1) waiting
  from closures c join organizations o on o.id=c.org where c.state='requested' or (c.state='closed' and c.erased is null) order by c.state='closed',c.created limit 100) x);
end$$;
-- Internal. run_approval calls these two after the second person agrees. No business record is deleted.
create or replace function close_business(i int) returns void language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 perform 1 from organizations where id=i and kind<>'platform' and status<>'closed' for update;
 if not found then raise exception 'This business is already closed' using errcode='23514'; end if;
 if billing_open(i) then raise exception 'End the subscription at the payment provider first' using errcode='23514'; end if;
 update closures set state='closed',decided=now(),decider=session_user_id() where org=i and state='requested';
 if not found then raise exception 'The owner withdrew this request' using errcode='23514'; end if;
 update organizations set status='closed' where id=i;
 update requests set expires=now() where buyer=i and status='open' and expires>now();
 update invitations set revoked=now() where org=i and accepted is null and revoked is null;
 update members set disabled=true where org=i;
 delete from sessions where member in (select id from members where org=i);
end$$;
create or replace function erase_members(i int) returns void language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 update closures set erased=now() where org=i and state='closed' and erased is null and exists(select from organizations where id=i and status='closed');
 if not found then raise exception 'Close the business first' using errcode='23514'; end if;
 delete from outbox where member in (select id from members where org=i) or recovery_email in (select email from members where org=i);
 delete from password_resets where member in (select id from members where org=i);
 delete from mfa_factors where member in (select id from members where org=i);
 delete from mfa_steps where member in (select id from members where org=i);
 update members set email='erased-'||id||'@erased.invalid',hash='erased' where org=i;
 update invitations set email='erased-invitation-'||id||'@erased.invalid' where org=i;
end$$;
-- What the member's own organization must know about its account.
create or replace function account_state() returns jsonb language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select jsonb_build_object('suspension',case when o.status='suspended' then jsonb_build_object('reason',o.suspension_reason,'since',o.suspended_at) end,
   'closure',(select jsonb_build_object('id',c.id,'state',c.state,'reason',c.reason,'note',c.note,'created',c.created,'decided',c.decided) from closures c
     where c.org=account_owner() and c.state<>'withdrawn' order by c.id desc limit 1))
  from organizations o where o.id=tenant_id() and is_customer()$$;
revoke all on function account_owner(),billing_open(int),closure_request(text),closure_withdraw(),closure_decline(int,text),closures_list(),close_business(int),erase_members(int),account_state() from public;
grant execute on function closure_request(text),closure_withdraw(),closure_decline(int,text),closures_list(),account_state() to growth_runtime;

-- 5. New approval kinds: a lost authenticator, a closure and the removal of personal data.
alter table approvals drop constraint if exists approvals_kind_check;
alter table approvals add constraint approvals_kind_check check(kind in ('suspend_business','restore_business','change_role','invite_staff','refund_decision','campaign_activation','sensitive_export','publish_journey','reset_mfa','close_business','erase_members'));
create or replace function approval_needs(k text) returns text language sql immutable set search_path=pg_catalog,pg_temp as
$$select case k when 'suspend_business' then 'accounts.suspend' when 'restore_business' then 'accounts.suspend' when 'change_role' then 'staff.manage' when 'invite_staff' then 'staff.manage'
  when 'refund_decision' then 'billing.decide' when 'campaign_activation' then 'ads.manage' when 'sensitive_export' then 'customers.read' when 'publish_journey' then 'engage.write'
  when 'reset_mfa' then 'support.write' when 'close_business' then 'accounts.suspend' when 'erase_members' then 'accounts.suspend' end$$;
create or replace function approval_request(k text,t int,d jsonb,why text) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare made int; clean jsonb:='{}'; who members%rowtype; about tickets%rowtype; begin
 if approval_needs(k) is null then raise exception 'Unknown approval kind' using errcode='22023'; end if;
 if not staff_can(approval_needs(k)) then raise exception 'Access denied' using errcode='42501'; end if;
 if k in ('suspend_business','restore_business') then
  if not exists(select from organizations where id=t and kind<>'platform' and status=case k when 'suspend_business' then 'verified' else 'suspended' end) then
   raise exception 'This business is not in the required status' using errcode='23514'; end if;
 elsif k='change_role' then
  if t=session_user_id() then raise exception 'You cannot change your own access' using errcode='42501'; end if;
  if not is_staff_role(d->>'role') then raise exception 'Choose a staff role' using errcode='22023'; end if;
  if not exists(select from members where id=t and org=tenant_id() and not disabled and role<>d->>'role') then
   raise exception 'Staff member unavailable or already in this role' using errcode='23514'; end if;
  clean:=jsonb_build_object('role',d->>'role');
 elsif k='invite_staff' then
  t:=null; clean:=jsonb_build_object('email',lower(trim(d->>'email')),'role',d->>'role');
  if clean->>'email' is null or length(clean->>'email')>180 or clean->>'email' !~ '^\S+@\S+\.\S+$' then raise exception 'Check email' using errcode='22023'; end if;
  if not is_staff_role(d->>'role') then raise exception 'Choose a staff role' using errcode='22023'; end if;
  if not sensitive_role(d->>'role') then raise exception 'This role needs no approval. Send the invitation.' using errcode='23514'; end if;
  if exists(select from members where email=clean->>'email' and not (org=tenant_id() and disabled)) then raise exception 'This email already has an account' using errcode='23514'; end if;
 elsif k='refund_decision' then
  if d->>'decision' is null or d->>'decision' not in ('kept','ended') then raise exception 'Invalid decision' using errcode='22023'; end if;
  if not exists(select from provider_refunds where payment_id=d->>'payment' and state='open') then raise exception 'This refund is not open' using errcode='23514'; end if;
  t:=null; clean:=jsonb_build_object('payment',d->>'payment','decision',d->>'decision');
 elsif k='campaign_activation' then
  if not exists(select from campaigns where id=t and status='approved') then raise exception 'This campaign is not ready to start' using errcode='23514'; end if;
 elsif k='publish_journey' then
  if t is null then raise exception 'Choose a journey' using errcode='22023'; end if;
 elsif k='reset_mfa' then
  if t=session_user_id() then raise exception 'Another person must ask for this reset' using errcode='42501'; end if;
  select m.* into who from members m join organizations o on o.id=m.org where m.id=t and not m.disabled and (o.kind<>'platform' or (o.id=tenant_id() and staff_can('staff.manage')));
  if not found then raise exception 'This member is unavailable' using errcode='23514'; end if;
  if not exists(select from mfa_factors where member=t) then raise exception 'This member has no authenticator' using errcode='23514'; end if;
  if coalesce(d->>'ticket','')<>'' then
   if d->>'ticket' !~ '^[0-9]{1,9}$' then raise exception 'Check ticket' using errcode='22023'; end if;
   select * into about from tickets where id=(d->>'ticket')::int and org=who.org;
   if not found then raise exception 'This ticket does not belong to the member''s business' using errcode='23514'; end if;
  end if;
  -- The identity check is part of the request, so the second person can judge it.
  if (d->>'identity') is null or not (d->>'identity')=any(case when who.org=tenant_id() then array['known_person'] else array['signed_in_owner','registry_callback'] end) then
   raise exception 'Record how you checked the identity' using errcode='22023'; end if;
  if d->>'identity'='signed_in_owner' and not exists(select from members a where a.id=about.author and a.org=who.org and a.role in ('owner','buyer') and a.id<>t and not a.disabled) then
   raise exception 'Give the ticket that the signed-in owner opened for this colleague' using errcode='23514'; end if;
  clean:=jsonb_build_object('identity',d->>'identity')||case when about.id is null then '{}' else jsonb_build_object('ticket',about.id::text) end;
 elsif k='close_business' then
  if not exists(select from closures where org=t and state='requested') then raise exception 'The owner did not ask to close this business' using errcode='23514'; end if;
  if billing_open(t) then raise exception 'End the subscription at the payment provider first. A closed business would still be charged.' using errcode='23514'; end if;
 elsif k='erase_members' then
  if not exists(select from closures where org=t and state='closed' and erased is null) then raise exception 'Close the business first' using errcode='23514'; end if;
 else t:=null;
 end if;
 update approvals set state='expired' where state='pending' and expires<=now();
 insert into approvals(kind,target,detail,reason,requester) values(k,t,clean,why,session_user_id()) returning id into made;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'approval_requested',made);
 return made;
end$$;
create or replace function run_approval(a approvals) returns void language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare done text; begin
 if a.target=session_user_id() and a.kind='reset_mfa' then raise exception 'Another person must decide this request' using errcode='42501'; end if;
 if a.kind in ('suspend_business','restore_business') then
  update organizations set status=case a.kind when 'suspend_business' then 'suspended' else 'verified' end,
   suspension_reason=case a.kind when 'suspend_business' then a.reason end
   where id=a.target and kind<>'platform' and status=case a.kind when 'suspend_business' then 'verified' else 'suspended' end;
  if not found then raise exception 'This business is not in the required status' using errcode='23514'; end if;
  done:=case a.kind when 'suspend_business' then 'business_suspended' else 'business_restored' end;
 elsif a.kind='change_role' then
  perform lock_staff(a.target,a.detail->>'role'<>'admin');
  if not is_staff_role(a.detail->>'role') then raise exception 'This role no longer exists' using errcode='23514'; end if;
  update members set role=a.detail->>'role' where id=a.target;
  delete from sessions where member=a.target;
  done:='staff_role_changed';
 elsif a.kind='refund_decision' then
  if not apply_refund(a.detail->>'payment',a.detail->>'decision',a.reason) then raise exception 'This refund is not open' using errcode='23514'; end if;
  done:='refund_'||(a.detail->>'decision');
 elsif a.kind='reset_mfa' then
  perform 1 from members where id=a.target and not disabled for update;
  if not found then raise exception 'This member is unavailable' using errcode='23514'; end if;
  -- The next sign-in needs the password, then shows a new setup key. See enroll() in mfa.js.
  update mfa_factors set secret=null,step=-1,recovery='{}',enroll=true,pending_expires=now()+interval '1 day',
   pending=uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid()) where member=a.target;
  if not found then raise exception 'This member has no authenticator' using errcode='23514'; end if;
  delete from mfa_steps where member=a.target;
  delete from sessions where member=a.target;
  done:='mfa_reset';
 elsif a.kind='close_business' then perform close_business(a.target); done:='business_closed';
 elsif a.kind='erase_members' then perform erase_members(a.target); done:='members_erased';
 else return; -- staff_invite or the owning module reads the approved record. See approval_granted.
 end if;
 insert into events(actor,org,action,target,detail) values(session_user_id(),tenant_id(),done,a.target,a.reason);
end$$;
create or replace function approvals_list() returns table(id int,kind text,target int,subject text,detail jsonb,reason text,state text,requester text,decider text,note text,created timestamptz,expires timestamptz,decided timestamptz,mine boolean)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select a.id,a.kind,a.target,case when a.kind in ('suspend_business','restore_business','close_business','erase_members') then (select name from organizations where id=a.target)
   when a.kind in ('change_role','reset_mfa') then (select email from members where id=a.target)
   when a.kind='campaign_activation' then (select l.title from campaigns c join listings l on l.id=c.listing where c.id=a.target) end,
  a.detail,a.reason,case when a.state='pending' and a.expires<=now() then 'expired' else a.state end,r.email,d.email,a.note,a.created,a.expires,a.decided,a.requester=session_user_id()
  from approvals a join members r on r.id=a.requester left join members d on d.id=a.decider
  where exists(select from organizations where id=tenant_id() and organizations.kind='platform') and (a.requester=session_user_id() or staff_can('approvals.decide'))
  order by (a.state='pending' and a.expires>now()) desc,a.id desc limit 100$$;

-- 6. Export. Each section is one fixed query with the organization as $1. Tables of a module that is not installed are skipped.
-- account-scenario.js fails when a table is in neither list, so a new table cannot be forgotten.
create or replace function export_sections() returns table(place bigint,section text,tables text[],owner_only boolean,query text) language sql immutable set search_path=pg_catalog,pg_temp as $$
select row_number() over(),* from (values
 ('members',array['members'],true,'select id,email,role,disabled from members where org=$1 order by id'),
 ('invitations',array['invitations'],true,'select id,email,role,expires,accepted member,revoked from invitations where org=$1 order by id'),
 ('verification',array['reviews'],true,'select version,evidence,submitted,confirmed,decided,reason from reviews where org=$1'),
 ('closure_requests',array['closures'],true,'select id,state,reason,note,created,decided from closures where org=$1 order by id'),
 ('listings',array['listings','listing_details'],false,'select l.id,l.title,l.category,l.details,l.price,l.minimum,l.visible,l.held,l.hold_reason,l.removed,to_jsonb(d)-''listing''-''org'' product from listings l left join listing_details d on d.listing=l.id where l.org=$1 order by l.id'),
 ('listing_images',array['listing_images'],false,'select listing,mime,octet_length(data) bytes,updated from listing_images where org=$1 order by listing'),
 ('saved_products',array['saved_products'],false,'select s.listing,l.title,s.created from saved_products s join listings l on l.id=s.listing where s.org=$1 order by s.listing'),
 ('saved_suppliers',array['saved_suppliers'],false,'select s.supplier,o.name from saved_suppliers s join organizations o on o.id=s.supplier where s.org=$1 order by s.supplier'),
 ('viewed_products',array['viewed_products'],false,'select listing,at from viewed_products where org=$1 order by listing'),
 ('inquiries',array['leads'],false,'select d.id,d.listing,d.note,d.qualified,d.consent_at from leads d join listings l on l.id=d.listing where $1 in (d.buyer,l.org) order by d.id'),
 ('inquiry_notes',array['lead_tracking'],false,'select lead,stage,note,updated from lead_tracking where org=$1 order by lead'),
 ('conversations',array['threads'],false,'select id,buyer,supplier,lead,request,created from threads where $1 in (buyer,supplier) order by id'),
 ('messages',array['messages'],false,'select m.id,m.thread conversation,m.sender=$1 sent,m.body,m.created from messages m join threads t on t.id=m.thread where $1 in (t.buyer,t.supplier) order by m.id'),
 ('message_files',array['files'],false,'select f.id,f.message,f.name,f.mime,f.size,f.org=$1 sent,f.created from files f join messages m on m.id=f.message join threads t on t.id=m.thread where $1 in (t.buyer,t.supplier) order by f.created,f.id'),
 ('verification_documents',array[]::text[],true,'select id,name,mime,size,created from files where org=$1 and purpose=''verification'' order by created,id'),
 ('contacts',array['contacts'],false,'select id,name,company,email,phone,tags,source,created,updated from contacts where org=$1 order by id'),
 ('deals',array['deals'],false,'select id,contact,lead,quote,title,value,stage,priority,owner,tags,lost_reason,source,created,updated,closed from deals where org=$1 order by id'),
 ('deal_activity',array['deal_activity'],false,'select id,deal,actor,kind,body,at from deal_activity where org=$1 order by id'),
 ('tasks',array['tasks'],false,'select id,deal,title,due,owner,done,created from tasks where org=$1 order by id'),
 ('requests',array['requests'],false,'select r.* from requests r where buyer=$1 order by id'),
 ('request_history',array['request_revisions'],false,'select v.* from request_revisions v join requests r on r.id=v.request where r.buyer=$1 order by v.request,v.revision'),
 ('request_invitations',array['request_invites'],false,'select i.* from request_invites i join requests r on r.id=i.request where $1 in (r.buyer,i.supplier) order by i.request,i.supplier'),
 ('request_refusals',array['request_declines'],false,'select i.* from request_declines i join requests r on r.id=i.request where $1 in (r.buyer,i.supplier) order by i.request,i.supplier'),
 ('quotations',array['quotes'],false,'select q.* from quotes q join requests r on r.id=q.request where $1 in (q.supplier,r.buyer) order by q.id'),
 ('quotation_history',array['quote_revisions'],false,'select v.* from quote_revisions v join quotes q on q.id=v.quote join requests r on r.id=q.request where $1 in (q.supplier,r.buyer) order by v.quote,v.revision'),
 ('orders',array['orders'],false,'select p.* from orders p join quotes q on q.id=p.quote join requests r on r.id=p.request where $1 in (q.supplier,r.buyer) order by p.id'),
 ('order_terms',array['order_terms'],false,'select t.* from order_terms t join orders p on p.id=t.order_id join quotes q on q.id=p.quote join requests r on r.id=p.request where $1 in (q.supplier,r.buyer) order by t.order_id'),
 ('order_history',array['order_history'],false,'select h.id,h.order_id,h.org,h.action,h.note,h.at from order_history h join orders p on p.id=h.order_id join quotes q on q.id=p.quote join requests r on r.id=p.request where $1 in (q.supplier,r.buyer) order by h.id'),
 ('ratings',array['supplier_ratings'],false,'select * from supplier_ratings where $1 in (buyer,supplier) order by order_id'),
 ('campaigns',array['campaigns'],true,'select c.* from campaigns c where org=$1 order by id'),
 ('campaign_history',array['campaign_steps'],true,'select s.id,s.campaign,s.status,s.note,s.at from campaign_steps s join campaigns c on c.id=s.campaign where c.org=$1 order by s.id'),
 ('campaign_texts',array['ad_creatives'],true,'select a.id,a.campaign,a.headline,a.body,a.state,a.reason,a.created from ad_creatives a join campaigns c on c.id=a.campaign where c.org=$1 order by a.id'),
 ('campaign_money',array['ad_entries'],true,'select a.id,a.campaign,a.kind,a.amount,a.note,a.created from ad_entries a join campaigns c on c.id=a.campaign where c.org=$1 order by a.id'),
 ('campaign_results',array['ad_results'],true,'select a.campaign,a.day,a.impressions,a.clicks,a.source from ad_results a join campaigns c on c.id=a.campaign where c.org=$1 order by a.campaign,a.day'),
 ('campaign_spend',array['campaign_ledger'],true,'select a.campaign,a.amount,a.recorded from campaign_ledger a join campaigns c on c.id=a.campaign where c.org=$1 order by a.campaign'),
 ('payments',array['payments'],true,'select id,plan,amount,revision,outcome,created from payments where org=$1 order by id'),
 ('payment_receipts',array['sandbox_receipts'],true,'select revision,payment,provider_id,refunded_payment from sandbox_receipts where org=$1 order by revision'),
 ('plan_grants',array['plan_grants'],true,'select id,kind,amount,ends,revoked,created from plan_grants where org=$1 order by id'),
 ('subscriptions',array['provider_intents'],true,'select id,plan,cycle,state,provider_status,created from provider_intents where org=$1 order by created,id'),
 ('subscription_payments',array['provider_settlements'],true,'select s.payment_id,s.intent subscription,s.amountminor,s.currency,s.period_start,s.period_end,s.invoice_id,s.created from provider_settlements s join provider_intents i on i.id=s.intent where i.org=$1 order by s.created,s.payment_id'),
 ('refunds',array['provider_refunds'],true,'select r.payment_id,r.paidminor,r.refundedminor,r.state,r.observed,r.decided from provider_refunds r join provider_intents i on i.id=r.intent where i.org=$1 order by r.payment_id'),
 ('billing_requests',array['provider_reviews'],true,'select id,intent subscription,kind,payment_id,reason,state,review_note,created,reviewed from provider_reviews where org=$1 order by created,id'),
 ('tickets',array['tickets'],false,'select id,subject,status,created,updated from tickets where org=$1 order by id'),
 ('ticket_messages',array['ticket_messages'],false,'select id,ticket,staff,body,at from ticket_messages where org=$1 and not internal order by id'),
 ('notifications',array['notifications'],false,'select id,kind,subject,body,page,created,read from notifications where org=$1 order by id'),
 ('activity',array['events'],true,'select id,actor member,action,target,created from events where org=$1 order by id'),
 ('usage',array['product_events'],true,'select id,name,at,actor member,source,props from product_events where org=$1 order by id'),
 ('guidance_preference',array['engage_preferences'],false,'select guidance,updated from engage_preferences where org=$1')
) s(section,tables,owner_only,query)$$;
create or replace function export_omitted() returns table(records text,why text,tables text[]) language sql immutable set search_path=pg_catalog,pg_temp as $$values
 ('Product image files','The file lists each image. Open the product to save the image.',array[]::text[]),
 ('Contents of attached files','The file lists each attachment. Open the conversation or the verification page to save it.',array['file_data']),
 ('Read marks and hidden notice kinds','They belong to one person and only change what that person sees.',array['thread_reads','muted_kinds']),
 ('Internal staff notes on tickets','Staff write them for each other.',array[]::text[]),
 ('Passwords, authenticators, sessions and security codes','They protect the account. A copy would be a risk.',array['sessions','mfa_factors','mfa_steps','password_resets','confirmations','outbox','receipts','rate_limits']),
 ('Internal approvals, follow-ups and customer groups','Staff use them to do their work. Decisions about your business appear in your account.',array['approvals','follow_ups','segments','segment_versions']),
 ('Progress in guidance journeys','The messages themselves are in notifications.',array['journey_runs','journey_steps','journey_members','onboarding_skips']),
 ('Payment provider notices and operator records','They hold only technical references. The payments are in subscription_payments.',array['provider_events','provider_operations']),
 ('Marketplace settings and totals','They hold no record of your business.',array['plan_catalog','billing_settings','environment_settings','role_permissions','feature_flags','job_runs','site_totals','engage_settings','engage_channels','journeys','journey_versions'])$$;
-- One page. Without a section it returns the first rows of every section, and "more" says where to continue.
create or replace function export_page(wanted text,start int,amount int) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare who int; owner boolean; s record; found_rows jsonb; records jsonb:='{}'; more jsonb:='{}'; begin
 select o.id,m.role in ('owner','buyer') into who,owner from members m join organizations o on o.id=m.org
  where m.id=session_user_id() and not m.disabled and o.kind<>'platform' and m.role in ('owner','sales','buyer');
 if who is null then raise exception 'Access denied' using errcode='42501'; end if;
 for s in select * from export_sections() x where (wanted is null or x.section=wanted) and (owner or not x.owner_only)
   and not exists(select from unnest(x.tables) t where to_regclass('growth.'||t) is null) order by x.place loop
  execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]'') from (%s offset $2 limit $3) x',s.query) into found_rows using who,greatest(start,0),amount+1;
  if jsonb_array_length(found_rows)>amount then found_rows:=found_rows-amount; more:=more||jsonb_build_object(s.section,greatest(start,0)+amount); end if;
  records:=records||jsonb_build_object(s.section,found_rows);
 end loop;
 if wanted is not null and records='{}' then raise exception 'Check section' using errcode='22023'; end if;
 if wanted is null then
  records:=jsonb_build_object('organization',(select jsonb_build_object('id',id,'name',name,'city',city,'kind',kind,'status',status,'bio',bio,'plan',plan,'ends',ends,'cycle',cycle,'trial',trial,'suspension_reason',suspension_reason) from organizations where id=who))||records
   ||jsonb_build_object('left_out',(select jsonb_agg(jsonb_build_object('records',o.records,'why',o.why)) from export_omitted() o)
    ||case when owner then '[]' else jsonb_build_array(jsonb_build_object('records','Members, billing, campaigns and account activity','why','Only the owner can download them.')) end);
 end if;
 return records||jsonb_build_object('more',more);
end$$;
revoke all on function export_sections(),export_omitted(),export_page(text,int,int) from public;
grant execute on function export_page(text,int,int) to growth_runtime;
commit;
