begin;
set local search_path=growth;
-- Removal is a soft delete. Inquiries and campaigns keep their listing reference.
alter table listings add column if not exists removed timestamptz;
-- A removed offering must not block the same title.
alter table listings drop constraint if exists listings_org_title_key;
create unique index if not exists listings_org_title_live on listings(org,title) where removed is null;
grant update(title,category,details,price,minimum,removed) on listings to growth_runtime;
commit;
