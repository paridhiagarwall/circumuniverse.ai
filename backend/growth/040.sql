begin;
set local search_path=growth;
-- QA-28. A registration that nobody confirmed holds no work. It leaves when its address joins a team, and after seven days.
create or replace function discard_waiting(home int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare part text; begin
 perform from organizations where id=home and unconfirmed for update;
 if not found then return false; end if;
 foreach part in array array['confirmations','reviews','notifications','follow_ups','journey_members','journey_runs','engage_preferences','product_events','events','members'] loop
  execute format('delete from growth.%I where org=$1',part) using home; end loop;
 delete from organizations where id=home;
 return true;
exception when foreign_key_violation then return false;
end$$;
create or replace function join_sales(secret text,mail text,pass_hash text)
 returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare invitation invitations%rowtype; who int; staff boolean; new_role text;
begin
 select * into invitation from invitations where digest=secret and email=mail and revoked is null and accepted is null and expires>clock_timestamp() for update;
 if not found then return false; end if;
 select kind='platform' into staff from organizations where id=invitation.org;
 new_role:=case when staff then invitation.role else 'sales' end;
 if staff and not is_staff_role(new_role) then return false; end if;
 -- The invitation proves the mailbox, so it wins over a registration that nobody confirmed.
 perform discard_waiting(m.org) from members m where m.email=mail and m.org<>invitation.org;
 select id into who from members where email=mail and org=invitation.org and (staff or role='sales') and disabled for update;
 if who is null then
  insert into members(org,role,email,hash) values(invitation.org,new_role,mail,pass_hash) returning id into who;
 else
  update members set hash=pass_hash,role=new_role,disabled=false where id=who;
  delete from sessions where member=who;
  delete from mfa_factors where member=who;
  delete from mfa_steps where member=who;
 end if;
 if staff then
  insert into mfa_factors(member,pending,pending_expires,enroll) values(who,
   uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid()),now()+interval '1 day',true);
 end if;
 update invitations set accepted=who where id=invitation.id;
 insert into events(actor,org,action,target) values(who,invitation.org,'invite_accepted',invitation.id);
 return true;
end$$;
create or replace function run_maintenance() returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare limits int; ended int; old_receipts int; old_runs int; waiting int:=0; home int; begin
 if not pg_try_advisory_xact_lock(741743,23) then return '{"skipped":true}'; end if;
 delete from rate_limits where ctid=any(array(select ctid from rate_limits where slot<now()-interval '25 hours' limit 5000)); get diagnostics limits=row_count;
 delete from sessions where ctid=any(array(select ctid from sessions where expires<now() limit 5000)); get diagnostics ended=row_count;
 delete from receipts where ctid=any(array(select ctid from receipts where created<now()-interval '30 days' limit 5000)); get diagnostics old_receipts=row_count;
 delete from job_runs where ctid=any(array(select ctid from job_runs where started<now()-interval '30 days' limit 5000)); get diagnostics old_runs=row_count;
 for home in select o.id from organizations o join reviews r on r.org=o.id where o.unconfirmed and r.submitted<now()-interval '7 days' order by o.id limit 500 loop
  if discard_waiting(home) then waiting:=waiting+1; end if; end loop;
 return jsonb_build_object('waiting',waiting,'rate_limits',limits,'sessions',ended,'receipts',old_receipts,'job_runs',old_runs);
end$$;
-- Says whether a token opens this address now. The holder of the token knows that already.
create or replace function token_waits(mail text,secret text) returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from confirmations c join members m on m.id=c.member where m.email=mail and c.digest=secret and c.expires>clock_timestamp())$$;
revoke all on function token_waits(text,text) from public;
grant execute on function token_waits(text,text) to growth_auth;
revoke all on function discard_waiting(int),join_sales(text,text,text),run_maintenance() from public;
grant execute on function join_sales(text,text,text) to growth_auth;
grant execute on function run_maintenance() to growth_worker;
commit;
