begin;
set local search_path=growth;
-- A supplier can revise an open quotation. Earlier versions are kept.
alter table quotes add column if not exists revision int not null default 1;
grant update(total,terms,expires,freight,revision) on quotes to growth_runtime;
drop policy if exists quote_revise on quotes;
create policy quote_revise on quotes for update to growth_runtime
 using(supplier=tenant_id() and actor_role() in ('owner','sales'))
 with check(supplier=tenant_id() and actor_role() in ('owner','sales'));
create table if not exists quote_revisions(
 quote int not null references quotes, revision int not null, total int not null, freight int not null,
 terms text not null, expires timestamptz not null, replaced timestamptz not null default now(),
 primary key(quote,revision));
alter table quote_revisions enable row level security;
revoke all on quote_revisions from public;
grant select,insert on quote_revisions to growth_runtime;
-- The subquery runs under quote row security, so both trading parties and nobody else can read.
drop policy if exists revision_read on quote_revisions;
create policy revision_read on quote_revisions for select to growth_runtime using(exists(select from quotes q where q.id=quote));
drop policy if exists revision_write on quote_revisions;
create policy revision_write on quote_revisions for insert to growth_runtime
 with check(exists(select from quotes q where q.id=quote and q.supplier=tenant_id()));
drop trigger if exists notify_revision on quotes;
create trigger notify_revision after update of revision on quotes for each row execute function notify_org();
commit;
