begin;
set local search_path=growth;
-- One small image per listing, stored with the data so row security and backups cover it.
create table if not exists listing_images(
 listing int primary key references listings on delete cascade, org int not null,
 mime text not null check(mime in ('image/png','image/jpeg','image/webp')),
 data bytea not null check(octet_length(data) between 12 and 300000),
 updated timestamptz not null default now(),
 foreign key(listing,org) references listings(id,org));
alter table listing_images enable row level security;
revoke all on listing_images from public;
grant select,insert,update(mime,data,updated) on listing_images to growth_runtime;
drop policy if exists listing_image_scope on listing_images;
create policy listing_image_scope on listing_images to growth_runtime
 using(org=tenant_id() and actor_role() in ('owner','sales'))
 with check(org=tenant_id() and actor_role() in ('owner','sales'));
-- Public reads are limited to listings that the marketplace already shows.
create or replace function listing_image(i int) returns table(mime text,data bytea,updated timestamptz)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select x.mime,x.data,x.updated from listing_images x where x.listing=i and exists(select from catalog c where c.id=i)$$;
create or replace function image_version(i int) returns bigint
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select (extract(epoch from updated)*1000)::bigint from listing_images where listing=i and exists(select from catalog c where c.id=i)$$;
revoke all on function listing_image(int),image_version(int) from public;
grant execute on function listing_image(int),image_version(int) to growth_runtime;
commit;
