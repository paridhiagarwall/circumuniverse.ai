-- Apply once per isolated database through migrate.sh. No ownership transfer.
begin;
set local search_path=growth;
do $$begin
 if not exists(select from pg_roles where rolname='growth_runtime') then
  create role growth_runtime login nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
 elsif exists(select from pg_roles where rolname='growth_runtime' and (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls))
 or exists(select from pg_auth_members where member='growth_runtime'::regrole) then
  raise exception 'Unsafe existing runtime role';
 end if;
end$$;
alter table organizations add column store_version integer not null default 0;
alter table leads add column consent_at timestamptz;
alter table requests add column expires timestamptz not null default now()+interval '30 days';
alter table quotes add column freight integer not null default 0 check(freight between 0 and total);
create table reviews(org int primary key references organizations, evidence text not null,
 version int not null default 1, submitted timestamptz default now(), reason text,
 reviewer int references members, decided timestamptz);
create table receipts(org int references organizations,actor int references members,
 key uuid, fingerprint text not null, response jsonb not null, created timestamptz default now(),
 primary key(org,actor,key));
create table campaign_ledger(campaign int primary key references campaigns,
 amount int not null check(amount>=0),actor int not null references members,recorded timestamptz default now());
create function tenant_id() returns int language sql stable as
 $$select nullif(current_setting('growth.org',true),'')::int$$;
create function actor_id() returns int language sql stable as
 $$select nullif(current_setting('growth.actor',true),'')::int$$;
create function actor_role() returns text language sql stable as
 $$select current_setting('growth.role',true)$$;
-- Small projections break recursion between trading partners' policies.
create function participated(r int) returns boolean language sql stable security definer
 set search_path=pg_catalog,growth as $$select exists(select from quotes where request=r and supplier=tenant_id())$$;
create function owns_request(r int) returns boolean language sql stable security definer
 set search_path=pg_catalog,growth as $$select exists(select from requests where id=r and buyer=tenant_id())$$;
create function session_user_id() returns int language sql stable security definer
 set search_path=pg_catalog,growth as $$select member from sessions where digest=current_setting('growth.digest',true) and expires>now()$$;
create view directory as select id,name,city,bio,status from organizations where status='verified';
create view campaign_counts as
 select d.campaign,count(*)::int leads,count(*) filter(where qualified)::int qualified
 from leads d join campaigns c on c.id=d.campaign
 where c.org=tenant_id() or actor_role() in ('ads','admin') group by d.campaign;
revoke all on all functions in schema growth from public;
grant usage on schema growth to growth_runtime;
grant execute on all functions in schema growth to growth_runtime;
grant usage on all sequences in schema growth to growth_runtime;
grant select on catalog,directory,campaign_counts to growth_runtime;
grant select,insert on organizations,members,sessions,listings,requests,quotes,orders,leads,payments,campaigns,events,reviews,receipts,campaign_ledger to growth_runtime;
grant update(status,bio,store_version,plan,revision,ends) on organizations to growth_runtime;
grant update(hash) on members to growth_runtime;
grant delete on sessions to growth_runtime;
grant update(visible) on listings to growth_runtime;
grant update(status) on requests to growth_runtime;
grant update(qualified) on leads to growth_runtime;
grant update(status,started,proposal,spend) on campaigns to growth_runtime;
grant update on reviews to growth_runtime;
do $$declare t text; begin
 foreach t in array array['organizations','members','sessions','listings','requests','quotes','orders','leads','payments','campaigns','events','reviews','receipts','campaign_ledger'] loop
 execute format('alter table %I enable row level security',t);
 end loop;
end$$;
create policy org_scope on organizations using (id=tenant_id() or actor_role()='admin')
 with check(id=tenant_id() or actor_role()='admin');
create policy account_scope on members using (id=actor_id() or id=session_user_id() or email=current_setting('growth.email',true))
 with check(org=tenant_id() or email=current_setting('growth.email',true));
create policy sessions_scope on sessions using (digest=current_setting('growth.digest',true) or member=actor_id())
 with check(member=actor_id());
create policy listing_scope on listings using(org=tenant_id() or actor_role()='admin')
 with check(org=tenant_id() or actor_role()='admin');
create policy request_read on requests for select using(buyer=tenant_id() or
 (actor_role() in ('owner','sales') and ((status='open' and expires>now()) or participated(id))));
create policy request_write on requests for insert with check(buyer=tenant_id() and actor_role()='buyer');
create policy request_update on requests for update using(buyer=tenant_id()) with check(buyer=tenant_id());
create policy quote_read on quotes for select using(supplier=tenant_id() or owns_request(request));
create policy quote_insert on quotes for insert with check(supplier=tenant_id() and actor_role() in ('owner','sales'));
create policy order_read on orders for select using(owns_request(request) or exists(select from quotes where id=quote and supplier=tenant_id()));
create policy order_insert on orders for insert with check(owns_request(request));
create policy lead_read on leads for select using(buyer=tenant_id() or exists(select from listings where id=listing and org=tenant_id()));
create policy lead_insert on leads for insert with check(buyer=tenant_id() and contact=actor_id() and consent_at is not null);
create policy lead_update on leads for update using(exists(select from listings where id=listing and org=tenant_id()));
create policy campaign_scope on campaigns using(org=tenant_id() or actor_role() in ('ads','admin'))
 with check(org=tenant_id() or actor_role()='ads');
create policy ledger_read on campaign_ledger for select using(exists(select from campaigns where id=campaign));
create policy ledger_insert on campaign_ledger for insert with check(actor_role()='ads' and actor=actor_id());
create policy payment_scope on payments using((org=tenant_id() and actor_role()='owner') or actor_role()='admin')
 with check(org=tenant_id() and actor_role()='owner');
create policy audit_read on events for select using(actor_role()='admin');
create policy audit_write on events for insert with check(actor=actor_id() and org=tenant_id());
create policy review_scope on reviews using(org=tenant_id() or actor_role()='admin');
create policy receipt_scope on receipts using(org=tenant_id() and actor=actor_id());
create function contact_email(lead_id int) returns text language sql stable security definer
 set search_path=pg_catalog,growth as $$select email from members m join leads d on d.contact=m.id join listings l on l.id=d.listing
 where d.id=lead_id and d.consent_at is not null and tenant_id() in (l.org,d.buyer)$$;
revoke execute on function contact_email(int) from public;
grant execute on function contact_email(int) to growth_runtime;
create index leads_contact_idx on leads(contact);
create index sessions_member_idx on sessions(member);
create index requests_open_idx on requests(expires) where status='open';
create function lock_request(r int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth as $$
begin
 perform id from requests where id=r and status='open' and expires>clock_timestamp() and actor_role() in ('sales','owner') for update;
 return found;
end$$;
revoke execute on function lock_request(int) from public;
grant execute on function lock_request(int) to growth_runtime;
commit;
