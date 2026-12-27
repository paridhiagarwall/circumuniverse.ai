-- Disposable seeded database only; execute as migration owner, never runtime.
\set ON_ERROR_STOP on
begin;
set local search_path=growth;
do $$begin
 if not exists(select from members where email='owner@example.test') or
    not exists(select from members where email='sales@example.test') then
  raise exception 'Seed context missing: run seed.js in a fresh isolated database';
 end if;
end$$;
select set_config('check.owner',(select id::text from members where email='owner@example.test'),true),
       set_config('check.other',(select id::text from members where email='sales@example.test'),true);
insert into sessions(digest,member,expires) values
 ('auth-boundary-own',current_setting('check.owner')::int,now()+interval '1 hour'),
 ('auth-boundary-other',current_setting('check.other')::int,now()+interval '1 hour'),
 ('auth-boundary-expired',current_setting('check.owner')::int,now()-interval '1 hour');
set local session authorization growth_runtime;
select set_config('growth.actor',current_setting('check.other'),true),
 set_config('growth.email','sales@example.test',true),
 set_config('growth.role','admin',true),set_config('growth.org','1',true);
set local growth.digest='auth-boundary-own';
do $$declare q text; begin
 if actor_id() is distinct from current_setting('check.owner')::int or
    (select count(*) from members)<>1 or
    exists(select from members where id<>session_user_id()) then
  raise exception 'runtime identity or member isolation failed';
 end if;
 if to_regclass('growth.mfa_factors') is not null then
  if has_table_privilege(current_user,'growth.mfa_factors','SELECT,INSERT,UPDATE,DELETE') then
   raise exception 'runtime has MFA factor access';
  end if;
 end if;
 if has_function_privilege(current_user,'register_account(text,text,text,text,text)','EXECUTE') or
    has_function_privilege(current_user,'join_sales(text,text,text)','EXECUTE') or
    pg_has_role(current_user,'growth_auth','MEMBER') then
  raise exception 'runtime has preauth authority';
 end if;
 foreach q in array array[
  'select hash from members',
  'select * from members',
  'update members set hash=''forged''',
  'update members set role=''admin''',
  'insert into sessions(digest,member) values(''forged'',1)',
  'delete from sessions',
  'update sessions set member=1',
  'select * from password_resets',
  'insert into password_resets(member,digest,expires) values(1,''forged'',now())',
  'update password_resets set digest=''forged''',
  'delete from password_resets',
  'select * from mfa_steps',
  'insert into mfa_steps(member,step) values(1,1)',
  'update mfa_steps set step=1',
  'select * from register_account(''Forbidden'',''Test'',''buyer'',''forbidden@example.test'',''hash'')',
  'select join_sales(''forbidden'',''forbidden@example.test'',''hash'')',
  'set local role growth_auth'
 ] loop
  begin
   execute q;
   raise exception 'runtime unexpectedly allowed: %',q;
  exception when insufficient_privilege then null;
  end;
 end loop;
end$$;
set local growth.digest='auth-boundary-expired';
do $$begin
 if actor_id() is not null or session_user_id() is not null or tenant_id() is not null or exists(select from members) then
  raise exception 'expired digest accepted actor hint';
 end if;
end$$;
set local growth.digest='missing';
do $$begin
 if actor_id() is not null or actor_role() is not null or exists(select from members) then
  raise exception 'missing digest accepted actor hint';
 end if;
end$$;
reset session authorization;
update members set disabled=true where id=current_setting('check.other')::int;
set local session authorization growth_runtime;
set local growth.digest='auth-boundary-other';
do $$begin
 if actor_id() is not null or session_user_id() is not null or tenant_id() is not null then
  raise exception 'disabled session accepted';
 end if;
end$$;
set local growth.digest='auth-boundary-own';
do $$begin
 if not end_session() then
  raise exception 'logout scope or result failed';
 end if;
 if end_session() then raise exception 'logout was not one-shot'; end if;
 if actor_id() is not null then raise exception 'logout retained identity'; end if;
end$$;
reset session authorization;
do $$begin
 if not exists(select from sessions where digest='auth-boundary-other') then
  raise exception 'logout removed foreign session';
 end if;
end$$;
update members set disabled=false where id=current_setting('check.other')::int;
set local role growth_auth;
set local growth.digest='missing';
select set_config('growth.actor',current_setting('check.owner'),true);
do $$begin
 if actor_id() is distinct from current_setting('check.owner')::int then
  raise exception 'trusted auth fallback unavailable';
 end if;
 perform hash from members where id=actor_id() for update;
 update members set hash=hash where id=actor_id();
 insert into password_resets(member,digest,expires) values(actor_id(),'auth-check-reset',now()+interval '1 hour');
 update password_resets set digest='auth-check-reset-new' where member=actor_id();
 delete from password_resets where member=actor_id();
 -- Recovery audit survives revocation: auth is trusted, runtime has no fallback.
 delete from sessions where member=actor_id();
 insert into events(actor,org,action) select actor_id(),org,'auth_recovery_check' from members where id=actor_id();
 insert into mfa_steps(member,step) values(actor_id(),1) on conflict(member) do update set step=mfa_steps.step+1;
end$$;
select id as new_member,org as new_org from register_account('Auth boundary fixture','Test','supplier','auth-boundary@example.test','synthetic-hash') \gset
insert into sessions(digest,member) values('auth-boundary-new',:new_member);
set local growth.digest='auth-boundary-new';
do $$begin
 if not exists(select from members m join organizations o on m.org=o.id where m.id=session_user_id()) then
  raise exception 'auth /me read unavailable';
 end if;
 insert into reviews(org,evidence) values(tenant_id(),'Synthetic review');
 update reviews set confirmed=now() where org=tenant_id();
 insert into confirmations(org,member,digest,expires) values(tenant_id(),actor_id(),'synthetic-confirm',now()+interval '1 hour');
 insert into events(actor,org,action) values(actor_id(),tenant_id(),'auth_boundary_check');
 insert into outbox(id,member,nonce,ciphertext,tag) values(gen_random_uuid(),actor_id(),
  decode(repeat('00',12),'hex'),decode('00','hex'),decode(repeat('00',16),'hex'));
end$$;
set local growth.digest='missing';
set local growth.email='owner@example.test';
insert into outbox(id,recovery_email,nonce,ciphertext,tag) values(gen_random_uuid(),'owner@example.test',
 decode(repeat('00',12),'hex'),decode('00','hex'),decode(repeat('00',16),'hex'));
reset session authorization;
-- Successful invitation acceptance uses only the auth-only definer.
insert into invitations(org,email,digest,expires) values(:new_org,'auth-join@example.test','auth-check-invite',now()+interval '1 hour');
set local role growth_auth;
do $$begin
 if not join_sales('auth-check-invite','auth-join@example.test','synthetic-hash') then
  raise exception 'auth invitation acceptance unavailable';
 end if;
end$$;
reset session authorization;
rollback;
-- The actual auth login also supports fallback without an explicit SET ROLE.
begin;
set local search_path=growth;
select set_config('check.owner',(select id::text from members where email='owner@example.test'),true);
set local session authorization growth_auth;
select set_config('growth.actor',current_setting('check.owner'),true);
do $$begin
 if actor_id() is distinct from current_setting('check.owner')::int then
  raise exception 'auth login fallback unavailable';
 end if;
end$$;
reset session authorization;
rollback;
-- A second runtime transaction proves identity settings did not leak through the pool.
begin;
set local search_path=growth;
set local session authorization growth_runtime;
do $$begin
 if actor_id() is not null or session_user_id() is not null or tenant_id() is not null or
    actor_role() is not null or exists(select from members) then
  raise exception 'fresh runtime context leaked';
 end if;
end$$;
rollback;
\echo 'Auth database boundary checks passed (fixtures rolled back).'
