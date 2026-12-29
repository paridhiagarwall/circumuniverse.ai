\set ON_ERROR_STOP on
select pg_advisory_lock(741743);
select to_regclass('growth.organizations') is null as fresh \gset
\if :fresh
\ir 001.sql
\endif
select to_regclass('growth.reviews') is null as need_scope \gset
\if :need_scope
\ir 002.sql
\endif
\ir 003.sql
\ir 004.sql
\ir 005.sql
\ir 006.sql
\ir 007.sql
\ir 008.sql
\ir 009.sql
\ir 010.sql
\ir 011.sql
\ir 012.sql
\ir 013.sql
\ir 014.sql
\ir 015.sql
\ir 016.sql
\ir 017.sql
\ir 018.sql
\ir 019.sql
\ir 020.sql
\ir 021.sql
\ir 022.sql
\ir 023.sql
\ir 024.sql
\ir 025.sql
\ir 026.sql
\ir 027.sql
\ir 028.sql
\ir 029.sql
\ir 030.sql
\ir 031.sql
\ir 032.sql
\ir 033.sql
\ir 034.sql
\ir 035.sql
\ir 036.sql
\ir 037.sql
\ir 038.sql
\ir 039.sql
\ir 040.sql
\ir 041.sql
\ir tuning.sql
select pg_advisory_unlock(741743);
