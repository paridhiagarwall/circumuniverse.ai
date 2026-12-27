-- Run with the migration account on disposable, seeded data.
\set ON_ERROR_STOP on
begin;
set local search_path=growth;
select id as a from organizations where name='Forma Works' \gset
select id as b from organizations where name='Relay Systems' \gset
select id as buyer from organizations where name='Cobalt Mills' \gset
insert into requests(buyer,title,qty) values (:buyer,'Policy test',1) returning id as rid \gset
insert into quotes(request,supplier,total,terms,expires) values (:rid,:b,125,'Confidential',now()+interval '1 day') returning id as qid \gset
insert into payments(org,plan,amount,revision,outcome) values (:b,'Pro',1499,-10,'paid');
insert into sessions(digest,member) select 'scope-a',id from members where email='owner@example.test';
insert into sessions(digest,member) select 'scope-b',id from members where email='vendor@example.test';
select set_config('growth.foreign_member',(select id::text from members where email='vendor@example.test'),true);
set local role growth_runtime;
set local growth.digest='scope-a';
select set_config('growth.org', :'a',true),set_config('growth.role','owner',true);
do $$begin
 if exists(select from quotes) or exists(select from payments) or exists(select from sessions where digest!='scope-a')
 or exists(select from members where org<>tenant_id()) or exists(select from organizations where id<>tenant_id()) then
  raise exception 'foreign row exposed';
 end if;
 if has_table_privilege(current_user,'organizations','TRUNCATE') or has_schema_privilege(current_user,'growth','CREATE') then raise exception 'privileged runtime'; end if;
 begin
  insert into listings(org,title,category,details,price,minimum) values ((select org from catalog where org<>tenant_id() limit 1),'Policy violation','Physical','test',1,1);
  raise exception 'foreign insert succeeded';
 exception when insufficient_privilege then null;
 end;
end$$;
select set_config('growth.org', :'b',true),set_config('growth.role','admin',true);
do $$begin if actor_role()<>'owner' or exists(select from payments) then raise exception 'context hint accepted'; end if; end$$;
do $$begin
 begin
  perform * from outbox;
  raise exception 'runtime read outbox';
 exception when insufficient_privilege then null;
 end;
 begin
  insert into outbox(id,member,nonce,ciphertext,tag) values(gen_random_uuid(),
   current_setting('growth.foreign_member')::int,
   decode(repeat('00',12),'hex'),decode('00','hex'),decode(repeat('00',16),'hex'));
  raise exception 'foreign outbox insert';
 exception when insufficient_privilege or check_violation then null;
 end;
 insert into outbox(id,member,nonce,ciphertext,tag) values(gen_random_uuid(),
  session_user_id(),decode(repeat('00',12),'hex'),decode('00','hex'),decode(repeat('00',16),'hex'));
end$$;
reset role;
set local role growth_delivery;
do $$begin
 if has_table_privilege(current_user,'growth.members','SELECT') or has_table_privilege(current_user,'growth.sessions','SELECT') then raise exception 'delivery private grants'; end if;
 if not exists(select from growth.outbox) then raise exception 'delivery invisible'; end if;
end$$;
reset role;
set local role growth_runtime;
set local growth.digest='scope-b';
do $$begin
 if not exists(select from quotes) or not exists(select from payments) then raise exception 'own data invisible'; end if;
end$$;
rollback;
begin;
set local role growth_runtime;
set local search_path=growth;
do $$begin
 if tenant_id() is not null or exists(select from payments) or exists(select from quotes) then raise exception 'context leaked'; end if;
end$$;
rollback;
begin;
set local role growth_runtime;
set local search_path=growth;
do $$begin
 perform count_site_event('pricing_viewed','pricing');
 if exists(select from site_totals) then raise exception 'website totals visible without an administrator'; end if;
 begin
  insert into site_totals(name,page,total) values('pricing_viewed','pricing',1000);
  raise exception 'website totals writable';
 exception when insufficient_privilege then null;
 end;
 begin
  perform count_site_event('anything','pricing');
  raise exception 'unknown website event accepted';
 exception when sqlstate '22023' then null;
 end;
end$$;
rollback;
