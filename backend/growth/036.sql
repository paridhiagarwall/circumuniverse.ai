begin;
set local search_path=growth;
-- Findings of docs/security/SECURITY_AUDIT.md that need a new object. Smaller corrections are in the file that owns the function.

-- SEC-13. A view with row rules must not run a caller's failing cast before those rules.
do $$declare v record; begin
 for v in select relname from pg_class where relnamespace='growth'::regnamespace and relkind='v' loop
  execute format('alter view %I set (security_barrier=true)',v.relname);
 end loop;
end$$;

-- SEC-12. The application role writes only the columns that a command sets. Status, dates and marks come from defaults and functions.
do $$declare r record; begin
 for r in select * from (values
  ('campaigns','org,listing,objective,audience,budget,days,channel,region'),
  ('listings','org,title,category,details,price,minimum'),
  ('requests','buyer,title,qty,category,city,needed,specs,notes,expires'),
  ('quotes','request,supplier,total,terms,expires,freight,lead_days,minimum,note'),
  ('orders','request,quote'),
  ('leads','buyer,listing,note,campaign,contact,consent_at'),
  ('payments','org,plan,amount,revision,outcome'),
  ('events','actor,org,action,target,detail'),
  ('receipts','org,actor,key,fingerprint,response'),
  ('supplier_ratings','order_id,buyer,supplier,stars,comment')) t(name,fields) loop
  execute format('revoke insert on %I from growth_runtime',r.name);
  execute format('grant insert(%s) on %I to growth_runtime',r.fields,r.name);
 end loop;
end$$;
revoke insert on campaign_ledger from growth_runtime;
revoke insert,update on reviews from growth_runtime;
grant update(evidence,version,submitted,reason,reviewer,decided) on reviews to growth_runtime;
create or replace function confirm_contact(secret text) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 delete from confirmations where org=tenant_id() and member=session_user_id() and digest=secret and expires>clock_timestamp();
 if not found then return false; end if;
 update reviews set confirmed=now() where org=tenant_id();
 return found;
end$$;
revoke all on function confirm_contact(text) from public;
grant execute on function confirm_contact(text) to growth_runtime;

-- SEC-05. A staff decision covers the product, not only its row. It lasts after the supplier removes the row.
create or replace function plain_title(t text) returns text language sql immutable set search_path=pg_catalog,pg_temp as
 $$select regexp_replace(lower(t),'[[:space:][:punct:]]+','','g')$$;
create or replace function guard_held_title() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if coalesce(actor_role(),'') not in ('owner','sales') then return new; end if;
 if tg_op='UPDATE' and plain_title(new.title)=plain_title(old.title) then return new; end if;
 if exists(select from listings where org=new.org and held and id<>new.id and plain_title(title)=plain_title(new.title)) then
  raise exception 'Marketplace staff hid a product with this title. Contact support.' using errcode='23514'; end if;
 -- Letters of other alphabets and signs without width can imitate a title, so a new name gets the same look as a new product.
 if not new.held and exists(select from listings where org=new.org and id<>new.id and held and not visible and (removed is null or removed>now()-interval '90 days')) then
  new.visible:=false; new.held:=true; new.hold_reason:='Another product of your business is hidden, so staff check this one first.'; end if;
 return new;
end$$;
revoke all on function plain_title(text),guard_held_title() from public;
drop trigger if exists guard_held_title on listings;
-- Triggers run by name. This one comes after guard_listing, which refuses a person who changes the reason of a hold.
drop trigger if exists guard_listing_title on listings;
create trigger guard_listing_title before insert or update of title on listings for each row execute function guard_held_title();

-- SEC-07. No row means that the address has an account. The business name is public, so its conflict is not a secret, and it comes first.
create or replace function register_org(company text,city_name text,kind_name text,mail text,pass_hash text)
 returns table(id integer,org integer) language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare new_org int;
begin
 if kind_name not in ('supplier','buyer') then raise exception 'Invalid organization type' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('register:'||mail,0));
 if exists(select from organizations o where o.name=company) then raise exception 'This business name is already in use' using errcode='23505'; end if;
 if exists(select from members m where m.email=mail) then return; end if;
 insert into organizations(name,city,kind) values(company,city_name,kind_name) returning organizations.id into new_org;
 return query insert into members(org,role,email,hash) values(new_org,case when kind_name='supplier' then 'owner' else 'buyer' end,mail,pass_hash)
 returning members.id,members.org;
end$$;

-- SEC-11. Nothing reads these approvals. An open request of a removed kind expires, and the old rows stay.
drop function if exists approval_granted(text,int);
update approvals set state='expired' where state='pending' and approval_needs(kind) is null;

-- Second review. A reviewer decides about the documents that it read, so a change of them makes a new version.
create or replace function follow_evidence() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 update reviews set version=version+1 where org=coalesce(new.org,old.org) and decided is null;
 return null;
end$$;
revoke all on function follow_evidence() from public;
drop trigger if exists follow_evidence on files;
drop trigger if exists follow_evidence_gone on files;
create trigger follow_evidence after insert on files for each row when(new.purpose='verification') execute function follow_evidence();
create trigger follow_evidence_gone after delete on files for each row when(old.purpose='verification') execute function follow_evidence();
-- A conversation, a quotation or an order stays readable when the other business is suspended or closed.
create or replace view partners with (security_barrier=true) as
 select o.id,o.name,o.city,o.status in ('suspended','closed') suspended from organizations o where o.status='verified' or o.id=tenant_id() or (o.status in ('suspended','closed') and (
  exists(select from quotes q join requests r on r.id=q.request where (r.buyer=tenant_id() and q.supplier=o.id) or (q.supplier=tenant_id() and r.buyer=o.id))
  or exists(select from threads t where (t.buyer=tenant_id() and t.supplier=o.id) or (t.supplier=tenant_id() and t.buyer=o.id))
  or exists(select from leads d join listings l on l.id=d.listing where (d.buyer=tenant_id() and l.org=o.id) or (l.org=tenant_id() and d.buyer=o.id))));
commit;
