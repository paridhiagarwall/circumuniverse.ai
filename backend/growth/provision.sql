\set ON_ERROR_STOP on
\ir migrate.sql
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
