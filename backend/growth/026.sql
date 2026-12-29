begin;
set local search_path=growth;
-- Product detail. One row per listing. The checks below hold for every writer, not only for the API.
create or replace function valid_sku(v text) returns boolean language sql immutable set search_path=pg_catalog,pg_temp as
 $$select coalesce(v ~ '^[A-Za-z0-9][A-Za-z0-9 ._/#-]{0,39}$',false)$$;
create or replace function valid_attributes(j jsonb) returns boolean language sql immutable set search_path=pg_catalog,pg_temp as $$
 select case when jsonb_typeof(j)='array' then jsonb_array_length(j)<=12
  and (select count(distinct lower(e->>'name'))=count(*) and coalesce(bool_and(case when jsonb_typeof(e)='object' then
    e-'name'-'value'='{}' and jsonb_typeof(e->'name')='string' and jsonb_typeof(e->'value')='string'
    and length(e->>'name') between 1 and 40 and length(e->>'value') between 1 and 120 end is true),true) from jsonb_array_elements(j) e)
 else false end$$;
create or replace function valid_whole(j jsonb) returns boolean language sql immutable set search_path=pg_catalog,pg_temp as
 $$select case when jsonb_typeof(j)='number' then j::numeric between 1 and 2147483647 and j::numeric=trunc(j::numeric) else false end$$;
create or replace function valid_tiers(j jsonb) returns boolean language plpgsql immutable set search_path=pg_catalog,growth,pg_temp as $$
declare e jsonb; quantity numeric:=0; price numeric:=2147483647; begin
 if jsonb_typeof(j) is distinct from 'array' or jsonb_array_length(j)>5 then return false; end if;
 for e in select value from jsonb_array_elements(j) with ordinality order by ordinality loop
  if jsonb_typeof(e)<>'object' or e-'minimum'-'price'<>'{}' or not valid_whole(e->'minimum') or not valid_whole(e->'price') then return false; end if;
  if (e->>'minimum')::numeric<=quantity or (e->>'price')::numeric>price then return false; end if;
  quantity:=(e->>'minimum')::numeric; price:=(e->>'price')::numeric;
 end loop;
 return true;
end$$;
create or replace function valid_variants(j jsonb) returns boolean language sql immutable set search_path=pg_catalog,growth,pg_temp as $$
 select case when jsonb_typeof(j)='array' then jsonb_array_length(j)<=20
  and (select count(distinct lower(e->>'label'))=count(*) and count(distinct lower(e->>'sku'))=count(*) and coalesce(bool_and(case when jsonb_typeof(e)='object' then
    e-'label'-'sku'-'price'='{}' and jsonb_typeof(e->'label')='string' and length(e->>'label') between 1 and 60
    and jsonb_typeof(e->'sku')='string' and valid_sku(e->>'sku') and (not e ? 'price' or valid_whole(e->'price')) end is true),true) from jsonb_array_elements(j) e)
 else false end$$;
create table if not exists listing_details(
 listing int primary key, org int not null, foreign key(listing,org) references listings(id,org) on delete cascade,
 sku text check(sku is null or valid_sku(sku)), lead_days int check(lead_days between 0 and 365),
 stock text check(stock in ('in_stock','made_to_order','out_of_stock')),
 attributes jsonb not null default '[]' check(valid_attributes(attributes)),
 tiers jsonb not null default '[]' check(valid_tiers(tiers)),
 variants jsonb not null default '[]' check(valid_variants(variants)),
 billing_unit text check(billing_unit in ('once','month','year','visit','user')), demo boolean not null default false,
 -- Copied from the listing, so the SKU index can ignore removed products.
 live boolean not null default true,
 version int not null default 1, updated timestamptz not null default now());
create unique index if not exists listing_details_sku on listing_details(org,lower(sku)) where live;
create table if not exists saved_products(
 org int not null references organizations, listing int not null references listings on delete cascade,
 created timestamptz not null default now(), primary key(org,listing));
-- A staff decision to hide a listing must survive the supplier's own restore command.
-- Before this file only staff could hide a listing without removing it, so those rows start on hold.
do $$begin
 if not exists(select from information_schema.columns where table_schema='growth' and table_name='listings' and column_name='held') then
  alter table listings add column held boolean not null default false;
  update listings set held=true where not visible and removed is null;
 end if;
end$$;
create or replace function guard_listing_visibility() returns trigger language plpgsql set search_path=pg_catalog,growth,pg_temp as $$
begin
 if coalesce(actor_role(),'') in ('owner','sales') then
  if new.visible and new.removed is not null then raise exception 'A removed product cannot be restored' using errcode='23514'; end if;
  if new.visible and not old.visible and old.held then raise exception 'Marketplace staff hid this product. Contact support.' using errcode='23514'; end if;
 elsif coalesce(actor_role(),'')<>'' and new.visible<>old.visible then new.held:=not new.visible;
 end if;
 return new;
end$$;
drop trigger if exists guard_listing_visibility on listings;
create trigger guard_listing_visibility before update of visible on listings for each row execute function guard_listing_visibility();

create or replace function guard_listing_details() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare l listings%rowtype; begin
 select * into l from listings where id=new.listing and org=new.org;
 new.live:=l.removed is null;
 new.updated:=now();
 -- The listing trigger below only copies state. It must not fail an edit of the listing itself.
 if pg_trigger_depth()>1 then return new; end if;
 if l.category='Physical' and (new.billing_unit is not null or new.demo) then
  raise exception 'Billing unit and demo apply to SaaS, Digital and Service only' using errcode='23514'; end if;
 if exists(select from jsonb_array_elements(new.tiers) t where (t->>'minimum')::numeric<l.minimum or (t->>'price')::numeric>l.price) then
  raise exception 'Price tiers must start at the minimum order or above and must not exceed the listed price' using errcode='23514'; end if;
 if exists(select from jsonb_array_elements(new.variants) v where lower(v->>'sku')=lower(new.sku)) then
  raise exception 'A variant needs its own SKU' using errcode='23514'; end if;
 return new;
end$$;
drop trigger if exists guard_listing_details on listing_details;
create trigger guard_listing_details before insert or update on listing_details for each row execute function guard_listing_details();
create or replace function sync_listing_details() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 update listing_details set live=new.removed is null,
  billing_unit=case when new.category<>'Physical' then billing_unit end,demo=demo and new.category<>'Physical'
  where listing=new.id and (live<>(new.removed is null) or (new.category='Physical' and (billing_unit is not null or demo)));
 return null;
end$$;
drop trigger if exists sync_listing_details on listings;
create trigger sync_listing_details after update of removed,category on listings for each row execute function sync_listing_details();

alter table listing_details enable row level security;
alter table saved_products enable row level security;
revoke all on listing_details,saved_products from public;
grant select,insert(listing,org,sku,lead_days,stock,attributes,tiers,variants,billing_unit,demo),
 update(sku,lead_days,stock,attributes,tiers,variants,billing_unit,demo,version) on listing_details to growth_runtime;
grant select,insert(org,listing),delete on saved_products to growth_runtime;
drop policy if exists detail_scope on listing_details;
create policy detail_scope on listing_details to growth_runtime
 using(org=tenant_id() and actor_role() in ('owner','sales')) with check(org=tenant_id() and actor_role() in ('owner','sales'));
drop policy if exists saved_product_scope on saved_products;
create policy saved_product_scope on saved_products to growth_runtime
 using(org=tenant_id() and actor_role()='buyer')
 with check(org=tenant_id() and actor_role()='buyer' and exists(select from catalog c where c.id=listing));

-- Public projection. It shows only what the marketplace already publishes.
-- A later price edit can leave a tier above the listed price. Such a tier is not offered to buyers.
create or replace view catalog_details as
 select c.id,c.org,c.title,c.category,c.details,c.price,c.minimum,c.visible,c.campaign,
  d.sku,d.lead_days,d.stock,d.billing_unit,coalesce(d.demo,false) demo,coalesce(d.attributes,'[]') attributes,
  coalesce((select jsonb_agg(t order by (t->>'minimum')::numeric) from jsonb_array_elements(d.tiers) t
   where (t->>'minimum')::numeric>=c.minimum and (t->>'price')::numeric<=c.price),'[]') tiers,
  coalesce(d.variants,'[]') variants
 from catalog c left join listing_details d on d.listing=c.id;
revoke all on catalog_details from public;
grant select on catalog_details to growth_runtime;
revoke all on function valid_sku(text),valid_attributes(jsonb),valid_whole(jsonb),valid_tiers(jsonb),valid_variants(jsonb),
 guard_listing_visibility(),guard_listing_details(),sync_listing_details() from public;
grant execute on function valid_sku(text),valid_attributes(jsonb),valid_whole(jsonb),valid_tiers(jsonb),valid_variants(jsonb) to growth_runtime;
commit;
