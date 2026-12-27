begin;
set local search_path=growth;
-- Erase a contact on request. A contact without deals disappears. With deals, the deals stay and the person leaves them.
create or replace function crm_erase_contact(which int) returns text language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if actor_role() not in ('owner','sales') then raise exception 'Access denied' using errcode='42501'; end if;
 perform 1 from contacts where id=which and org=tenant_id() for update;
 if not found then return null; end if;
 if exists(select from deals where contact=which) then
  -- Without the partner link, a later inquiry of the same business makes a new contact.
  update contacts set name='Removed contact '||which,company='',email=null,phone=null,tags='{}',partner=null,updated=now() where id=which;
  return 'cleared';
 end if;
 delete from contacts where id=which;
 return 'deleted';
end$$;
create or replace function crm_delete_task(which int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if actor_role() not in ('owner','sales') then raise exception 'Access denied' using errcode='42501'; end if;
 delete from tasks where id=which and org=tenant_id();
 return found;
end$$;
revoke all on function crm_erase_contact(int),crm_delete_task(int) from public;
grant execute on function crm_erase_contact(int),crm_delete_task(int) to growth_runtime;
commit;
