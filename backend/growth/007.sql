begin;
set local search_path=growth;
-- Use session-derived authority instead of trusting caller-supplied role and tenant hints.
create or replace function tenant_id() returns integer language sql stable security definer
 set search_path=pg_catalog,growth as $$select m.org from members m where m.id=session_user_id() and not disabled$$;
create or replace function actor_role() returns text language sql stable security definer
 set search_path=pg_catalog,growth as $$select case when m.role in ('owner','sales') and o.status!='verified' then 'pending' else m.role end
 from members m join organizations o on o.id=m.org where m.id=session_user_id() and not disabled$$;
alter policy supplier_owner on sandbox_receipts using(org=tenant_id() and actor_role()='owner');
revoke insert on organizations,members from growth_runtime;
create or replace function register_org(company text,city_name text,kind_name text,mail text,pass_hash text)
 returns table(id integer,org integer) language plpgsql security definer set search_path=pg_catalog,growth as $$
declare new_org int;
begin
 if kind_name not in ('supplier','buyer') then raise exception 'Invalid organization type'; end if;
 insert into organizations(name,city,kind) values(company,city_name,kind_name) returning organizations.id into new_org;
 return query insert into members(org,role,email,hash) values(new_org,case when kind_name='supplier' then 'owner' else 'buyer' end,mail,pass_hash)
 returning members.id,members.org;
end$$;
create or replace function join_sales(secret text,mail text,pass_hash text)
 returns boolean language plpgsql security definer set search_path=pg_catalog,growth as $$
declare invitation invitations%rowtype; who int;
begin
 select * into invitation from invitations where digest=secret and email=mail and revoked is null and accepted is null and expires>clock_timestamp() for update;
 if not found then return false; end if;
 insert into members(org,role,email,hash) values(invitation.org,'sales',mail,pass_hash) returning id into who;
 update invitations set accepted=who where id=invitation.id;
 insert into events(actor,org,action,target) values(who,invitation.org,'invite_accepted',invitation.id);
 return true;
end$$;
revoke execute on function register_org(text,text,text,text,text),join_sales(text,text,text) from public;
grant execute on function register_org(text,text,text,text,text),join_sales(text,text,text) to growth_runtime;
alter policy invitation_scope on invitations using(org=tenant_id() and actor_role()='owner');
-- Pre-upgrade pending applicants return to evidence submission rather than receiving implicit approval.
with legacy as (
 update organizations o set status='rejected' where status='pending' and kind!='platform' and not exists(select from reviews r where r.org=o.id) returning id
)
insert into reviews(org,evidence,reason,decided) select id,'','Submit a registry reference and confirm your contact.',now() from legacy;
commit;
