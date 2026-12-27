begin;
set local search_path=growth;
-- SQL009 provisions the trusted, distinct growth_auth identity.
-- Serialize first-application detection across concurrent migration runners.
select pg_advisory_xact_lock(731010, 10);
do $$begin
 if to_regclass('growth.mfa_factors') is null then
  -- Shared-key-era privileged sessions cannot survive independent enrollment.
  delete from sessions s using members m
   where s.member=m.id and m.role in ('admin','ads');
 end if;
end$$;
create table if not exists mfa_factors (
 member integer primary key references members(id) on delete cascade,
 secret bytea check(secret is null or octet_length(secret)=48),
 pending bytea check(pending is null or octet_length(pending)=48),
 pending_expires timestamptz,
 step bigint not null default -1 check(step>=-1),
 recovery text[] not null default '{}',
 check((pending is null)=(pending_expires is null)),
 check(secret is not null or pending is not null),
 check(cardinality(recovery)<=10)
);
alter table mfa_factors enable row level security;
alter table mfa_factors force row level security;
revoke all on mfa_factors from public,growth_runtime,growth_auth;
grant select,insert,update,delete on mfa_factors to growth_auth;
drop policy if exists mfa_auth on mfa_factors;
create policy mfa_auth on mfa_factors for all to growth_auth using(true) with check(true);
-- No runtime table grants or caller-controlled actor policies. Status is served
-- by the authenticated authpool transaction through manageFactor.
revoke all on mfa_steps from growth_runtime;
commit;
