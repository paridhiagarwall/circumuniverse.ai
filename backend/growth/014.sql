begin;
set local search_path=growth;
-- Operators can release a refund review hold. The action stays in the audit table.
alter table provider_operations drop constraint if exists provider_operations_operation_check;
alter table provider_operations add constraint provider_operations_operation_check
 check(operation in ('retry_event','bind_intent','clear_review'));
-- A new invitation reactivates a revoked sales member of the same organization.
create or replace function join_sales(secret text,mail text,pass_hash text)
 returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare invitation invitations%rowtype; who int;
begin
 select * into invitation from invitations where digest=secret and email=mail and revoked is null and accepted is null and expires>clock_timestamp() for update;
 if not found then return false; end if;
 select id into who from members where email=mail and org=invitation.org and role='sales' and disabled for update;
 if who is null then
  insert into members(org,role,email,hash) values(invitation.org,'sales',mail,pass_hash) returning id into who;
 else
  update members set hash=pass_hash,disabled=false where id=who;
  delete from sessions where member=who;
  delete from mfa_factors where member=who;
  delete from mfa_steps where member=who;
 end if;
 update invitations set accepted=who where id=invitation.id;
 insert into events(actor,org,action,target) values(who,invitation.org,'invite_accepted',invitation.id);
 return true;
end$$;
commit;
