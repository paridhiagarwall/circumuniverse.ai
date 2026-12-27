begin;
set local search_path=growth;
-- The version rises when the text or price of a listing changes, whichever command changes it.
alter table listings add column if not exists version int not null default 1;
create or replace function listing_version() returns trigger language plpgsql set search_path=pg_catalog,growth,pg_temp as $$
begin
 new.version:=old.version+1;
 return new;
end$$;
drop trigger if exists listing_version on listings;
create trigger listing_version before update on listings for each row
 when ((old.title,old.category,old.details,old.price,old.minimum) is distinct from (new.title,new.category,new.details,new.price,new.minimum)) execute function listing_version();
-- The public store address answers for suppliers only. A buyer has no storefront.
create or replace function has_storefront(which int) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from organizations where id=which and kind='supplier' and status='verified')$$;
revoke all on function has_storefront(int) from public;
grant execute on function has_storefront(int) to growth_runtime;
commit;
