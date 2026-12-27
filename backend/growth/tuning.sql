begin;
set local search_path=growth;
-- This file runs last. It covers every policy that the numbered files create.
-- A session function in a policy runs once per row. Inside a subquery it runs once per statement.
do $$declare p record; pattern text:='(?<!SELECT )\m((?:tenant_id|actor_role|session_user_id)\(\)|staff_can\(''[^'']*''::text\))'; command text; begin
 for p in select tablename,policyname,qual,with_check from pg_policies where schemaname='growth' and (qual~pattern or with_check~pattern) loop
  command:=format('alter policy %I on %I',p.policyname,p.tablename);
  if p.qual is not null then command:=command||' using('||regexp_replace(p.qual,pattern,'(select \1)','g')||')'; end if;
  if p.with_check is not null then command:=command||' with check('||regexp_replace(p.with_check,pattern,'(select \1)','g')||')'; end if;
  execute command;
 end loop;
end$$;
-- Indexes for foreign keys that pages and jobs read. Keys that only record who acted stay without one.
create index if not exists members_org on members(org);
create index if not exists leads_campaign on leads(campaign) where campaign is not null;
create index if not exists provider_settlements_intent on provider_settlements(intent);
create index if not exists provider_refunds_intent on provider_refunds(intent);
create index if not exists provider_reviews_intent on provider_reviews(intent);
create index if not exists supplier_ratings_supplier on supplier_ratings(supplier);
create index if not exists campaigns_listing on campaigns(listing);
create index if not exists deals_contact on deals(contact);
create index if not exists tasks_deal on tasks(deal) where deal is not null;
create index if not exists saved_products_listing on saved_products(listing);
create index if not exists plan_grants_org on plan_grants(org);
create index if not exists journey_runs_org on journey_runs(org);
create index if not exists follow_ups_org on follow_ups(org);
commit;
