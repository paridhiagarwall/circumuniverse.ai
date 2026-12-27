\set ON_ERROR_STOP on
\getenv payment_mode GROWTH_PAYMENT_MODE
begin;
select pg_advisory_xact_lock(741743);
select set_config('growth.configure_mode',:'payment_mode',true);
do $$declare target text:=current_setting('growth.configure_mode'); old text; begin
 if target not in ('fixture','provider_fixture','razorpay_test') then raise exception 'Invalid payment mode'; end if;
 select mode into old from growth.billing_settings where singleton for update;
 if old is distinct from target then
  if old<>'fixture' or exists(select from growth.payments) or exists(select from growth.provider_intents)
   or exists(select from growth.organizations where plan<>'Free' and ends>now()) then
   raise exception 'Use a fresh isolated provider database; mode changes with history require reviewed migration';
  end if;
  update growth.billing_settings set mode=target where singleton;
 end if;
end$$;
commit;
