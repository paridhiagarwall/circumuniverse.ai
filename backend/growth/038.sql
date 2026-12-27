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
commit;
