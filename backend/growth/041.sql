begin;
set local search_path=growth;
-- PostgreSQL lets everyone run a new function. These three have no secret, but nobody outside the application needs them.
revoke all on function cycle_step(text),next_end(timestamptz,timestamptz,text),listing_version() from public;
grant execute on function cycle_step(text),next_end(timestamptz,timestamptz,text) to growth_runtime,growth_payments,growth_worker;
do $$begin
 if exists(select from pg_proc p,aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.pronamespace='growth'::regnamespace and a.grantee=0 and a.privilege_type='EXECUTE') then
  raise exception 'A growth function is open to everyone'; end if;
end$$;
commit;
