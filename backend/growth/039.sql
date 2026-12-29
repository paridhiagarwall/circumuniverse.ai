begin;
set local search_path=growth;
-- SEC-07. A new business stays closed until its email is confirmed, so no answer tells whether an address has an account.
alter table organizations add column if not exists unconfirmed boolean not null default false;
update organizations o set unconfirmed=true where status='pending' and not unconfirmed and exists(select from reviews r where r.org=o.id and r.confirmed is null);
-- A name belongs to the business that confirmed it. Two waiting registrations can use one name, so the name tells nothing either.
alter table organizations drop constraint if exists organizations_name_key;
-- 001 makes this index only when the name is free, so the narrower one keeps the name.
do $$begin
 if not exists(select from pg_indexes where schemaname='growth' and indexname='org_name' and indexdef like '%unconfirmed%') then
  drop index if exists org_name;
  create unique index org_name on organizations(lower(name)) where not unconfirmed;
 end if;
end$$;
-- No row means that the address has an account. A registration that nobody confirmed is replaced, so a lost message needs no support.
create or replace function register_account(company text,city_name text,kind_name text,mail text,pass_hash text)
 returns table(id int,org int,created boolean) language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare old members%rowtype; staff_role text:=case when kind_name='supplier' then 'owner' else 'buyer' end; begin
 if kind_name not in ('supplier','buyer') then raise exception 'Invalid organization type' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('register:'||mail,0));
 if exists(select from organizations o where lower(o.name)=lower(company) and not o.unconfirmed) then raise exception 'This business name is already in use' using errcode='23505'; end if;
 select * into old from members m where m.email=mail for update;
 if found then
  update organizations o set name=company,city=city_name,kind=kind_name where o.id=old.org and o.unconfirmed;
  if not found then return; end if;
  update members m set role=staff_role,hash=pass_hash where m.id=old.id;
  return query select old.id,old.org,false; return;
 end if;
 insert into organizations(name,city,kind,unconfirmed) values(company,city_name,kind_name,true) returning organizations.id into old.org;
 return query insert into members(org,role,email,hash) values(old.org,staff_role,mail,pass_hash) returning members.id,members.org,true;
end$$;
-- The caller checked the password. The token proves the mailbox. Both together open the business.
create or replace function confirm_account(who int,secret text,new_name text) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare home int; begin
 select o.id into home from members m join organizations o on o.id=m.org where m.id=who and o.unconfirmed for update of o;
 if home is null then return false; end if;
 delete from confirmations where org=home and member=who and digest=secret and expires>clock_timestamp();
 if not found then return false; end if;
 update reviews set confirmed=now() where org=home;
 update organizations set unconfirmed=false,name=coalesce(new_name,name) where id=home;
 return true;
end$$;
revoke all on function register_account(text,text,text,text,text),confirm_account(int,text,text) from public;
grant execute on function register_account(text,text,text,text,text),confirm_account(int,text,text) to growth_auth;
-- Registration and sign-in have no session yet. The trusted role then works for the one member that it named, as its audit rule does.
drop policy if exists auth_before_session on organizations;
create policy auth_before_session on organizations for select to growth_auth using(id=(select m.org from members m where m.id=actor_id()));
drop policy if exists auth_before_session on reviews;
create policy auth_before_session on reviews for all to growth_auth using(org=(select m.org from members m where m.id=actor_id())) with check(org=(select m.org from members m where m.id=actor_id()));
drop policy if exists auth_before_session on confirmations;
create policy auth_before_session on confirmations for all to growth_auth using(org=(select m.org from members m where m.id=actor_id())) with check(org=(select m.org from members m where m.id=actor_id()));
-- The steps above replace these two.
drop function if exists register_org(text,text,text,text,text);
drop function if exists confirm_contact(text);
commit;
