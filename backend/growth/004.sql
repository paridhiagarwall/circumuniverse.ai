begin;
set local search_path=growth;
create table if not exists mfa_steps (
 member integer primary key references members(id) on delete cascade,
 step bigint not null
);
create table if not exists password_resets (
 member integer primary key references members(id) on delete cascade,
 digest text unique not null,
 expires timestamptz not null
);
grant select, insert, update(step) on mfa_steps to growth_runtime;
grant select, insert, update(digest,expires), delete on password_resets to growth_runtime;
grant update(hash) on members to growth_runtime;
commit;
