\set ON_ERROR_STOP on
\ir migrate.sql
begin;
\getenv runtime_password GROWTH_RUNTIME_PASSWORD
select length(:'runtime_password')>=32 as strong \gset
\if :strong
alter role growth_runtime password :'runtime_password';
\else
do $$begin raise exception 'Set a private random runtime password'; end$$;
\endif

\getenv delivery_password GROWTH_DELIVERY_PASSWORD
select length(:'delivery_password')>=32 as strong \gset
\if :strong
alter role growth_delivery password :'delivery_password';
\else
do $$begin raise exception 'Set a private random delivery password'; end$$;
\endif

\getenv auth_password GROWTH_AUTH_PASSWORD
select length(:'auth_password')>=32 as strong \gset
\if :strong
alter role growth_auth password :'auth_password';
\else
do $$begin raise exception 'Set a private random authentication password'; end$$;
\endif

\getenv payments_password GROWTH_PAYMENTS_PASSWORD
select length(:'payments_password')>=32 as strong \gset
\if :strong
alter role growth_payments password :'payments_password';
\else
do $$begin raise exception 'Set a private random payment worker password'; end$$;
\endif
select :'payments_password'<>:'runtime_password' and :'payments_password'<>:'delivery_password' and :'payments_password'<>:'auth_password' as unique_payment \gset
\if :unique_payment
\else
do $$begin raise exception 'Use distinct payment credentials'; end$$;
\endif

\getenv worker_password GROWTH_WORKER_PASSWORD
select length(:'worker_password')>=32 and :'worker_password' not in (:'runtime_password',:'delivery_password',:'auth_password',:'payments_password') as strong \gset
\if :strong
alter role growth_worker password :'worker_password';
\else
do $$begin raise exception 'Set a distinct private random worker password'; end$$;
\endif

select :'auth_password'<>:'runtime_password' and :'auth_password'<>:'delivery_password'
 and :'runtime_password'<>:'delivery_password' as distinct_credentials \gset
\if :distinct_credentials
\else
do $$begin raise exception 'Use distinct role passwords'; end$$;
\endif
commit;
