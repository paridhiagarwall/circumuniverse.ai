begin;
set local search_path=growth;
-- Administration: staff, two-person approval, support desk, feature flags and staff read access.
-- Functions that change protected data check the caller themselves, so a direct SQL call has the same limits as the API.

-- 1. Read and decision access by permission instead of the admin role.
-- (select staff_can(...)) runs once per statement, not once per row.
drop policy if exists staff_read on organizations;
create policy staff_read on organizations for select to growth_runtime using((select staff_can('accounts.read')) or (select staff_can('support.read')));
drop policy if exists staff_verify on organizations;
create policy staff_verify on organizations for update to growth_runtime using(kind<>'platform' and (select staff_can('businesses.verify')))
 with check(kind<>'platform' and (select staff_can('businesses.verify')));
drop policy if exists staff_read on reviews;
create policy staff_read on reviews for select to growth_runtime using((select staff_can('businesses.verify')));
drop policy if exists staff_verify on reviews;
create policy staff_verify on reviews for update to growth_runtime using((select staff_can('businesses.verify'))) with check((select staff_can('businesses.verify')));
drop policy if exists staff_read on listings;
create policy staff_read on listings for select to growth_runtime using((select staff_can('listings.moderate')));
drop policy if exists staff_moderate on listings;
create policy staff_moderate on listings for update to growth_runtime using((select staff_can('listings.moderate'))) with check((select staff_can('listings.moderate')));
drop policy if exists staff_read on payments;
create policy staff_read on payments for select to growth_runtime using((select staff_can('billing.read')));
drop policy if exists staff_read on provider_refunds;
create policy staff_read on provider_refunds for select to growth_runtime using((select staff_can('billing.read')));
drop policy if exists staff_read on provider_intents;
create policy staff_read on provider_intents for select to growth_runtime using((select staff_can('billing.read')));
drop policy if exists audit_read on events;
create policy audit_read on events for select using((select staff_can('audit.read')));
drop policy if exists job_runs_read on job_runs;
create policy job_runs_read on job_runs for select to growth_runtime using((select staff_can('jobs.read')));
drop policy if exists site_totals_read on site_totals;
create policy site_totals_read on site_totals for select to growth_runtime using((select staff_can('analytics.read')));

-- The wider update policies above must not widen what may change. These triggers run as the caller,
-- so current_user is growth_runtime for direct SQL and the owner inside a checked function.
create or replace function guard_org() returns trigger language plpgsql set search_path=pg_catalog,growth,pg_temp as $$
begin
 if current_user<>'growth_runtime' then return new; end if;
 if new.id<>tenant_id() and (new.bio,new.store_version) is distinct from (old.bio,old.store_version) then
  raise exception 'Staff cannot edit a storefront' using errcode='42501'; end if;
 if new.status is distinct from old.status and not coalesce(case
  when old.status='rejected' and new.status='pending' then new.id=tenant_id()
  when old.status='pending' and new.status in ('verified','rejected') then staff_can('businesses.verify')
  when (old.status,new.status) in (('verified','suspended'),('suspended','verified')) then actor_role()='admin' and staff_can('accounts.suspend')
  else false end,false) then raise exception 'Status change refused' using errcode='42501'; end if;
 return new;
end$$;
drop trigger if exists guard_org on organizations; create trigger guard_org before update on organizations for each row execute function guard_org();
create or replace function guard_listing() returns trigger language plpgsql set search_path=pg_catalog,growth,pg_temp as $$
begin
 if current_user='growth_runtime' and old.org is distinct from tenant_id()
  and (new.visible or (to_jsonb(new)-'visible')<>(to_jsonb(old)-'visible')) then
  raise exception 'Staff can only hide a listing' using errcode='42501'; end if;
 return new;
end$$;
drop trigger if exists guard_listing on listings; create trigger guard_listing before update on listings for each row execute function guard_listing();
revoke all on function guard_org(),guard_listing() from public;

-- 2. Accounts. Emails are complete only for customers.read.
create or replace function shown_email(mail text) returns text language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select case when staff_can('customers.read') then mail else left(mail,1)||'***@'||split_part(mail,'@',2) end$$;
revoke all on function shown_email(text) from public;
create or replace function accounts_search(q text,town text,state text,sort_kind text,page int)
 returns table(id int,name text,city text,kind text,status text,plan text,email text) language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('accounts.read') then raise exception 'Access denied' using errcode='42501'; end if;
 return query select o.id,o.name,o.city,o.kind,o.status,plan_now(o.plan,o.ends,o.grace_until),
  (select shown_email(m.email) from members m where m.org=o.id and m.role in ('owner','buyer') order by m.id limit 1)
  from organizations o where o.kind<>'platform' and position(lower(coalesce(q,'')) in lower(o.name))>0
  and position(lower(coalesce(town,'')) in lower(o.city))>0 and coalesce(state,'') in ('',o.status) and coalesce(sort_kind,'') in ('',o.kind)
  order by lower(o.name),o.id limit 26 offset least(greatest(coalesce(page,0),0),1000)*25;
end$$;
-- The audit record is part of the read, so no caller can view an account without one.
create or replace function account_detail(i int) returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare o organizations%rowtype; begin
 if not staff_can('accounts.read') then raise exception 'Access denied' using errcode='42501'; end if;
 select * into o from organizations where id=i and kind<>'platform';
 if not found then return null; end if;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'account_viewed',i);
 return jsonb_build_object('id',o.id,'name',o.name,'city',o.city,'kind',o.kind,'status',o.status,
  'plan',jsonb_build_object('name',plan_now(o.plan,o.ends,o.grace_until),'ends',o.ends,'grace_until',o.grace_until),
  'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'email',shown_email(m.email),'role',m.role,'disabled',m.disabled) order by m.id),'[]') from members m where m.org=i),
  'review',(select jsonb_build_object('version',r.version,'submitted',r.submitted,'confirmed',r.confirmed,'decided',r.decided,'reason',r.reason,
    'evidence',case when staff_can('businesses.verify') then r.evidence end) from reviews r where r.org=i),
  'history',(select coalesce(jsonb_agg(jsonb_build_object('action',e.action,'at',e.created) order by e.id desc),'[]') from
    (select * from events where (action='business_verification_submitted' and org=i) or (action in ('business_verified','business_rejected','business_suspended','business_restored') and target=i) order by id desc limit 50) e),
  'counts',jsonb_build_object('listings',(select count(*) from listings where org=i and visible),
    'inquiries',(select count(*) from leads d join listings l on l.id=d.listing where i in (d.buyer,l.org)),
    'requests',(select count(*) from requests where buyer=i),
    'quotations',(select count(*) from quotes q join requests r on r.id=q.request where i in (q.supplier,r.buyer)),
    'orders',(select count(*) from orders p join quotes q on q.id=p.quote join requests r on r.id=p.request where i in (q.supplier,r.buyer)),
    'open_tickets',(select count(*) from tickets where org=i and status<>'closed')),
  'listings',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'title',l.title) order by l.id desc),'[]') from (select id,title from listings where org=i and visible order by id desc limit 25) l),
  'events',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'action',e.action,'target',e.target,'at',e.created) order by e.id desc),'[]') from (select * from events where org=i order by id desc limit 20) e));
end$$;

-- 3. Staff. An invitation carries the role. Only staff_invite can set it.
alter table invitations add column if not exists role text not null default 'sales';
revoke insert,update on invitations from growth_runtime;
grant insert(org,email,digest,expires) on invitations to growth_runtime;
create or replace function is_staff_role(r text) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from role_permissions where role=r)$$;
revoke all on function is_staff_role(text) from public;
-- Marks a new staff member who must set up an authenticator at the first sign-in. See mfa.js.
alter table mfa_factors add column if not exists enroll boolean not null default false;
create or replace function join_sales(secret text,mail text,pass_hash text)
 returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare invitation invitations%rowtype; who int; staff boolean; new_role text;
begin
 select * into invitation from invitations where digest=secret and email=mail and revoked is null and accepted is null and expires>clock_timestamp() for update;
 if not found then return false; end if;
 select kind='platform' into staff from organizations where id=invitation.org;
 new_role:=case when staff then invitation.role else 'sales' end;
 if staff and not is_staff_role(new_role) then return false; end if;
 select id into who from members where email=mail and org=invitation.org and (staff or role='sales') and disabled for update;
 if who is null then
  insert into members(org,role,email,hash) values(invitation.org,new_role,mail,pass_hash) returning id into who;
 else
  update members set hash=pass_hash,role=new_role,disabled=false where id=who;
  delete from sessions where member=who;
  delete from mfa_factors where member=who;
  delete from mfa_steps where member=who;
 end if;
 if staff then
  insert into mfa_factors(member,pending,pending_expires,enroll) values(who,
   uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid()),now()+interval '1 day',true);
 end if;
 update invitations set accepted=who where id=invitation.id;
 insert into events(actor,org,action,target) values(who,invitation.org,'invite_accepted',invitation.id);
 return true;
end$$;
-- Roles that take part in a two-person check or manage staff. Such an invitation needs a second person when two or more people can approve.
create or replace function sensitive_role(r text) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from role_permissions where role=r and permission in ('approvals.decide','staff.manage','ads.manage'))$$;
create or replace function enough_deciders() returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select count(*)>=2 from members m join role_permissions p on p.role=m.role and p.permission='approvals.decide' where m.org=tenant_id()
  -- A decider who was removed this week still counts, so nobody can remove the others and then invite alone.
  and (not m.disabled or exists(select from events e where e.action='staff_disabled' and e.target=m.id and e.created>now()-interval '7 days'))$$;
revoke all on function sensitive_role(text),enough_deciders() from public;
create or replace function staff_list() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('staff.manage') then raise exception 'Access denied' using errcode='42501'; end if;
 return jsonb_build_object(
  'staff',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'email',m.email,'role',m.role,'disabled',m.disabled,
    'mfa',exists(select from mfa_factors f where f.member=m.id and f.secret is not null)) order by m.disabled,m.id),'[]') from members m where m.org=tenant_id()),
  'invitations',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'expires',i.expires) order by i.id desc),'[]')
    from invitations i where i.org=tenant_id() and i.accepted is null and i.revoked is null and i.expires>now()),
  'approval_roles',(select coalesce(jsonb_agg(role order by role),'[]') from (select distinct role from role_permissions) r where enough_deciders() and sensitive_role(role)),
  'approved',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'email',a.detail->>'email','role',a.detail->>'role') order by a.id),'[]') from approvals a
    where a.kind='invite_staff' and a.requester=session_user_id() and a.state='approved' and a.used is null and a.decided>now()-interval '7 days'),
  'roles',(select jsonb_object_agg(role,permissions) from (select role,jsonb_agg(permission order by permission) permissions from role_permissions group by role) r));
end$$;
create or replace function staff_invite(mail text,new_role text,secret text) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare made int; granted int; begin
 perform pg_advisory_xact_lock(741743,27);
 if not staff_can('staff.manage') then raise exception 'Access denied' using errcode='42501'; end if;
 if not is_staff_role(new_role) then raise exception 'Choose a staff role' using errcode='22023'; end if;
 if exists(select from members where email=mail and not (org=tenant_id() and disabled)) then raise exception 'This email already has an account' using errcode='23514'; end if;
 if exists(select from invitations where org=tenant_id() and email=mail and accepted is null and revoked is null and expires>now()) then
  raise exception 'This email already has an open invitation' using errcode='23514'; end if;
 if sensitive_role(new_role) and enough_deciders() then
  -- One approval pays for one invitation with exactly this email and role.
  update approvals set used=now() where id=(select id from approvals where kind='invite_staff' and requester=session_user_id() and state='approved' and used is null
   and decided>now()-interval '7 days' and detail=jsonb_build_object('email',mail,'role',new_role) order by id limit 1 for update) returning id into granted;
  if granted is null then raise exception 'This role needs approval from a second person. Ask for approval first.' using errcode='23514'; end if;
 end if;
 insert into invitations(org,email,digest,expires,role) values(tenant_id(),mail,secret,now()+interval '1 day',new_role) returning id into made;
 if granted is null and sensitive_role(new_role) then
  insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'staff_invited_without_approval',made);
 end if;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'staff_invited',made);
 return made;
end$$;
create or replace function staff_uninvite(i int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('staff.manage') then raise exception 'Access denied' using errcode='42501'; end if;
 update invitations set revoked=now() where id=i and org=tenant_id() and accepted is null and revoked is null;
 if not found then return false; end if;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'staff_invite_revoked',i);
 return true;
end$$;
-- Internal. Serializes staff changes, so two changes at once cannot remove the last administrator.
create or replace function lock_staff(i int,removes_admin boolean) returns members language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare m members%rowtype; begin
 perform pg_advisory_xact_lock(741743,27);
 select * into m from members where id=i and org=tenant_id() and not disabled for update;
 if not found then raise exception 'Staff member unavailable' using errcode='23514'; end if;
 if i=session_user_id() then raise exception 'You cannot change your own access' using errcode='42501'; end if;
 if m.role='admin' and removes_admin and not exists(select from members where org=m.org and role='admin' and not disabled and id<>i) then
  raise exception 'Keep at least one administrator' using errcode='23514'; end if;
 return m;
end$$;
create or replace function staff_disable(i int) returns void language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('staff.manage') then raise exception 'Access denied' using errcode='42501'; end if;
 perform lock_staff(i,true);
 -- The caller may have lost access while it waited for the lock.
 if not staff_can('staff.manage') then raise exception 'Access denied' using errcode='42501'; end if;
 update members set disabled=true where id=i;
 delete from sessions where member=i;
 update tickets set assignee=null where assignee=i and status<>'closed';
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'staff_disabled',i);
end$$;

-- 4. Two-person approval.
create table if not exists approvals(
 id serial primary key,
 kind text not null,
 target int, detail jsonb not null default '{}', reason text not null check(length(reason) between 1 and 300),
 state text not null default 'pending' check(state in ('pending','approved','rejected','expired')),
 requester int not null references members, decider int references members, note text check(length(note)<=300),
 created timestamptz not null default now(), expires timestamptz not null default now()+interval '7 days', decided timestamptz,
 check((state in ('approved','rejected'))=(decider is not null)), check((decider is null)=(decided is null)), check(decider<>requester));
alter table approvals add column if not exists used timestamptz;
alter table approvals drop constraint if exists approvals_kind_check;
alter table approvals add constraint approvals_kind_check check(kind in ('suspend_business','restore_business','change_role','invite_staff','refund_decision','campaign_activation','sensitive_export','publish_journey')) not valid; -- 034.sql adds kinds. Rows may already use them when the files run again.
drop index if exists approvals_open;
create unique index approvals_open on approvals(kind,coalesce(target,0),coalesce(detail->>'payment',detail->>'email',''),(case when kind='sensitive_export' then requester else 0 end)) where state='pending';
alter table approvals enable row level security;
revoke all on approvals from public,growth_runtime;
grant select on approvals to growth_runtime;
drop policy if exists approval_read on approvals;
create policy approval_read on approvals for select to growth_runtime using(requester=(select session_user_id()) or (select staff_can('approvals.decide')));
create or replace function approval_needs(k text) returns text language sql immutable set search_path=pg_catalog,pg_temp as
 $$select case k when 'suspend_business' then 'accounts.suspend' when 'restore_business' then 'accounts.suspend' when 'change_role' then 'staff.manage' when 'invite_staff' then 'staff.manage'
  when 'refund_decision' then 'billing.decide' when 'campaign_activation' then 'ads.manage' when 'sensitive_export' then 'customers.read' when 'publish_journey' then 'engage.write' end$$;
create or replace function approval_request(k text,t int,d jsonb,why text) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare made int; clean jsonb:='{}'; begin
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
 else t:=null;
 end if;
 update approvals set state='expired' where state='pending' and expires<=now();
 insert into approvals(kind,target,detail,reason,requester) values(k,t,clean,why,session_user_id()) returning id into made;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'approval_requested',made);
 return made;
end$$;
-- Internal. The checks for the caller are in decide_refund and approval_decide.
create or replace function apply_refund(payment text,decision text,remark text) returns boolean
 language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare found_refund provider_refunds%rowtype; owner_org int;
begin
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
-- One step for administrators only. Finance uses a refund_decision approval.
create or replace function decide_refund(payment text,decision text,remark text) returns boolean
 language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if actor_role() is distinct from 'admin' or not staff_can('billing.decide') then raise exception 'Refund review unavailable' using errcode='42501'; end if;
 return apply_refund(payment,decision,remark);
end$$;
-- Internal dispatcher. It runs inside the decision, so the action and the decision succeed or fail together.
create or replace function run_approval(a approvals) returns void language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare done text; begin
 if a.kind in ('suspend_business','restore_business') then
  update organizations set status=case a.kind when 'suspend_business' then 'suspended' else 'verified' end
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
 else return; -- staff_invite or the owning module reads the approved record. See approval_granted.
 end if;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),done,a.target);
end$$;
create or replace function approval_decide(i int,ok boolean,remark text) returns text language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare a approvals%rowtype; next_state text:=case when ok then 'approved' else 'rejected' end; begin
 if not staff_can('approvals.decide') then raise exception 'Access denied' using errcode='42501'; end if;
 select * into a from approvals where id=i for update;
 if not found or ok is null or a.state<>'pending' or a.expires<=now() then raise exception 'This request is closed or expired' using errcode='23514'; end if;
 if a.requester=session_user_id() then raise exception 'Another person must decide this request' using errcode='42501'; end if;
 if a.kind in ('change_role','invite_staff') and (a.target=session_user_id() or not exists(select from members where id=a.requester and org=tenant_id())) then
  raise exception 'You cannot decide this staff request' using errcode='42501'; end if;
 if ok then
  if not exists(select from members m join organizations o on o.id=m.org join role_permissions p on p.role=m.role
    where m.id=a.requester and not m.disabled and o.kind='platform' and p.permission=approval_needs(a.kind)) then
   raise exception 'The requester no longer has this permission' using errcode='23514'; end if;
  perform run_approval(a);
 end if;
 update approvals set state=next_state,decider=session_user_id(),note=nullif(remark,''),decided=now() where id=i;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'approval_'||next_state,i);
 return next_state;
end$$;
-- For the modules that own campaign activation and journey publishing. True while an approval is less than 7 days old.
create or replace function approval_granted(k text,t int) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select staff_can(approval_needs(k)) and exists(select from approvals where kind=k and target=t and state='approved' and decided>now()-interval '7 days')$$;
create or replace function approvals_list() returns table(id int,kind text,target int,subject text,detail jsonb,reason text,state text,requester text,decider text,note text,created timestamptz,expires timestamptz,decided timestamptz,mine boolean)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select a.id,a.kind,a.target,case when a.kind in ('suspend_business','restore_business') then (select name from organizations where id=a.target)
   when a.kind='change_role' then (select email from members where id=a.target)
   when a.kind='campaign_activation' then (select l.title from campaigns c join listings l on l.id=c.listing where c.id=a.target) end,
  a.detail,a.reason,case when a.state='pending' and a.expires<=now() then 'expired' else a.state end,r.email,d.email,a.note,a.created,a.expires,a.decided,a.requester=session_user_id()
  from approvals a join members r on r.id=a.requester left join members d on d.id=a.decider
  where exists(select from organizations where id=tenant_id() and organizations.kind='platform') and (a.requester=session_user_id() or staff_can('approvals.decide'))
  order by (a.state='pending' and a.expires>now()) desc,a.id desc limit 100$$;
create or replace function open_refunds() returns table(payment text,name text,paidminor bigint,refundedminor bigint,observed timestamptz)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select r.payment_id,o.name,r.paidminor,r.refundedminor,r.observed from provider_refunds r join provider_intents i on i.id=r.intent join organizations o on o.id=i.org
  where r.state='open' and staff_can('billing.read') order by r.observed,r.payment_id limit 50$$;

-- 5. Support desk. The database hides internal notes from customers.
create table if not exists tickets(
 id serial primary key, org int not null references organizations, author int not null references members,
 subject text not null check(length(subject) between 1 and 160), status text not null default 'open' check(status in ('open','answered','closed')),
 priority text not null default 'normal' check(priority in ('low','normal','high','urgent')), assignee int references members,
 created timestamptz not null default now(), updated timestamptz not null default now(), unique(id,org));
create index if not exists tickets_queue on tickets(status,updated);
create index if not exists tickets_org on tickets(org,id desc);
create table if not exists ticket_messages(
 id bigserial primary key, ticket int not null, org int not null, foreign key(ticket,org) references tickets(id,org), author int not null references members,
 staff boolean not null default false, internal boolean not null default false check(staff or not internal),
 body text not null check(length(body) between 1 and 2000), at timestamptz not null default now());
create index if not exists ticket_messages_ticket on ticket_messages(ticket,id);
alter table tickets enable row level security; alter table ticket_messages enable row level security;
revoke all on tickets,ticket_messages from public,growth_runtime;
grant select,insert(org,author,subject),update(status,priority,assignee,updated) on tickets to growth_runtime;
grant select,insert(ticket,org,author,staff,internal,body) on ticket_messages to growth_runtime;
grant usage on sequence tickets_id_seq,ticket_messages_id_seq to growth_runtime;
create or replace function is_customer() returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from members m join organizations o on o.id=m.org where m.id=session_user_id() and not m.disabled and o.kind<>'platform')$$;
drop policy if exists ticket_customer on tickets;
create policy ticket_customer on tickets for select to growth_runtime using(org=(select tenant_id()) and (select is_customer()));
drop policy if exists ticket_open on tickets;
create policy ticket_open on tickets for insert to growth_runtime with check(org=tenant_id() and author=session_user_id() and is_customer());
drop policy if exists ticket_staff on tickets;
create policy ticket_staff on tickets for select to growth_runtime using((select staff_can('support.read')));
drop policy if exists ticket_triage on tickets;
create policy ticket_triage on tickets for update to growth_runtime using((select staff_can('support.write'))) with check((select staff_can('support.write')));
drop policy if exists message_customer on ticket_messages;
create policy message_customer on ticket_messages for select to growth_runtime using(org=(select tenant_id()) and not internal and (select is_customer()));
drop policy if exists message_reply on ticket_messages;
create policy message_reply on ticket_messages for insert to growth_runtime with check(org=tenant_id() and author=session_user_id() and not staff and not internal and is_customer());
drop policy if exists message_staff on ticket_messages;
create policy message_staff on ticket_messages for select to growth_runtime using((select staff_can('support.read')));
drop policy if exists message_answer on ticket_messages;
create policy message_answer on ticket_messages for insert to growth_runtime with check(staff and author=session_user_id() and staff_can('support.write'));
create or replace function support_team() returns table(id int,email text) language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select m.id,m.email from members m join role_permissions p on p.role=m.role and p.permission='support.write'
  where m.org=tenant_id() and not m.disabled and staff_can('support.read') order by m.email$$;
create or replace function guard_ticket() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if new.assignee is not null and new.assignee is distinct from old.assignee and not exists(select from support_team() s where s.id=new.assignee) then
  raise exception 'Assign the ticket to a support colleague' using errcode='23514'; end if;
 return new;
end$$;
drop trigger if exists guard_ticket on tickets; create trigger guard_ticket before update of assignee on tickets for each row execute function guard_ticket();
-- A customer reply reopens the ticket. A public staff answer marks it answered. An internal note changes nothing.
create or replace function follow_ticket() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not new.internal then update tickets set status=case when new.staff then 'answered' else 'open' end,updated=now() where id=new.ticket; end if;
 return null;
end$$;
drop trigger if exists follow_ticket on ticket_messages; create trigger follow_ticket after insert on ticket_messages for each row execute function follow_ticket();
create or replace function ticket_people(t int) returns table(id int,email text) language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select m.id,case when o.kind='platform' then m.email else shown_email(m.email) end from members m join organizations o on o.id=m.org
  where staff_can('support.read') and m.id in (select author from ticket_messages where ticket=t union select author from tickets where tickets.id=t)$$;

-- 6. Feature flags. Flags are NOT permissions. A flag decides if a feature is released to a session.
-- Access to data is decided only by row security, roles and staff_can. Never use flag_on as an access check.
create table if not exists environment_settings(singleton boolean primary key default true check(singleton), name text not null check(name in ('local','preview','production')));
insert into environment_settings(name) values('local') on conflict do nothing;
revoke all on environment_settings from public;
create table if not exists feature_flags(
 id serial primary key, key text not null unique check(key ~ '^[a-z][a-z0-9_]{1,59}$'), description text not null check(length(description) between 1 and 300),
 enabled boolean not null default false,
 environments text[] not null default '{}' check(environments <@ array['local','preview','production']),
 organizations int[] not null default '{}' check(cardinality(organizations)<=200),
 roles text[] not null default '{}' check(cardinality(roles)<=20),
 percentage int not null default 0 check(percentage between 0 and 100),
 emergency_off boolean not null default false, version int not null default 1, updated timestamptz not null default now(), editor int references members);
alter table feature_flags enable row level security;
revoke all on feature_flags from public,growth_runtime;
grant select,insert(key,description,enabled,environments,organizations,roles,percentage,emergency_off),
 update(description,enabled,environments,organizations,roles,percentage,emergency_off) on feature_flags to growth_runtime;
grant usage on sequence feature_flags_id_seq to growth_runtime;
drop policy if exists flags_write on feature_flags;
create policy flags_write on feature_flags to growth_runtime using((select staff_can('flags.write'))) with check((select staff_can('flags.write')));
create or replace function touch_flag() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 new.editor:=session_user_id(); new.updated:=now();
 if tg_op='UPDATE' then new.version:=old.version+1; end if;
 return new;
end$$;
create or replace function audit_flag() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if session_user_id() is not null then insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),case
  when tg_op='INSERT' then 'flag_created' when new.emergency_off and not old.emergency_off then 'flag_emergency_off'
  when new.enabled<>old.enabled then case when new.enabled then 'flag_enabled' else 'flag_disabled' end else 'flag_changed' end,new.id); end if;
 return null;
end$$;
drop trigger if exists touch_flag on feature_flags; create trigger touch_flag before insert or update on feature_flags for each row execute function touch_flag();
drop trigger if exists audit_flag on feature_flags; create trigger audit_flag after insert or update on feature_flags for each row execute function audit_flag();
-- Listed organizations are always included. The percentage adds others by a stable hash, so an organization keeps its result.
-- An empty environment or role list means no limit. An unknown flag or a signed-out session is off.
create or replace function flag_on(flag text) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select coalesce((select f.enabled and not f.emergency_off
   and (cardinality(f.environments)=0 or (select name from environment_settings)=any(f.environments))
   and (cardinality(f.roles)=0 or m.role=any(f.roles))
   and (m.org=any(f.organizations) or ('x'||substr(md5(f.key||':'||m.org),1,8))::bit(32)::bigint%100<f.percentage)
  from feature_flags f join members m on m.id=session_user_id() and not m.disabled where f.key=flag),false)$$;
create or replace function flags_mine() returns text[] language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select coalesce(array_agg(key order by key),'{}') from feature_flags where flag_on(key)$$;

-- 7. Overview and system health. Counts only, computed from stored rows.
create or replace function overview() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare money boolean:=staff_can('billing.read') or staff_can('analytics.read'); begin
 if not staff_can('overview.read') then raise exception 'Access denied' using errcode='42501'; end if;
 return jsonb_build_object(
  'organizations',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'status',status,'total',n) order by kind,status),'[]') from (select kind,status,count(*) n from organizations where kind<>'platform' group by kind,status) o),
  'live_listings',(select count(*) from catalog),
  'open_requests',(select count(*) from requests where status='open' and expires>now()),
  'pending_verifications',(select count(*) from organizations where kind<>'platform' and status='pending'),
  'open_tickets',(select count(*) from tickets where status<>'closed'),
  'open_approvals',(select count(*) from approvals where state='pending' and expires>now()),
  'open_refunds',(select count(*) from provider_refunds where state='open'))
  -- Contracted value: the monthly price of every plan active now. It is not collected money.
  ||case when money then (select jsonb_build_object('active_paid_plans',count(*),'mrr_contracted',coalesce(sum(p.monthly),0))
    from organizations o join plan_catalog p on p.code=plan_now(o.plan,o.ends,o.grace_until) where p.monthly>0 and o.kind='supplier') else '{}' end;
end$$;
create or replace function system_health() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('jobs.read') then raise exception 'Access denied' using errcode='42501'; end if;
 return jsonb_build_object(
  'jobs',(select coalesce(jsonb_agg(to_jsonb(j) order by j.name),'[]') from (select name,max(started) last_started,max(finished) filter(where ok) last_success,
    count(*) filter(where started>now()-interval '1 day') runs,count(*) filter(where ok is false and started>now()-interval '1 day') failures from job_runs group by name) j),
  'outbox',(select jsonb_build_object('waiting',count(*) filter(where attempts<5),'retrying',count(*) filter(where attempts between 1 and 4),'stopped',count(*) filter(where attempts>=5),'oldest',min(created)) from outbox where expires>now()),
  'provider_events',(select jsonb_build_object('waiting',count(*) filter(where state='queued'),'retrying',count(*) filter(where state='queued' and attempts>0),'failed',count(*) filter(where state='failed')) from provider_events));
end$$;

-- Every function starts closed. Only the entry points are open to the application role.
revoke all on function accounts_search(text,text,text,text,int),account_detail(int),staff_list(),staff_invite(text,text,text),staff_uninvite(int),lock_staff(int,boolean),staff_disable(int),
 approval_needs(text),approval_request(text,int,jsonb,text),apply_refund(text,text,text),decide_refund(text,text,text),run_approval(approvals),approval_decide(int,boolean,text),approval_granted(text,int),approvals_list(),open_refunds(),
 is_customer(),support_team(),guard_ticket(),follow_ticket(),ticket_people(int),touch_flag(),audit_flag(),flag_on(text),flags_mine(),overview(),system_health() from public;
grant execute on function accounts_search(text,text,text,text,int),account_detail(int),staff_list(),staff_invite(text,text,text),staff_uninvite(int),staff_disable(int),
 approval_request(text,int,jsonb,text),decide_refund(text,text,text),approval_decide(int,boolean,text),approval_granted(text,int),approvals_list(),open_refunds(),
 is_customer(),support_team(),ticket_people(int),flag_on(text),flags_mine(),overview(),system_health() to growth_runtime;
commit;
