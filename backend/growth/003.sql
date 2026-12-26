begin;
set local search_path=growth;

create table if not exists sandbox_receipts (
  org int not null references organizations,
  revision int not null check (revision >= 0),
  payment int not null unique references payments,
  provider_id uuid not null unique,
  refunded_payment int unique references payments,
  payload text not null,
  signature bytea not null,
  public_key text not null,
  primary key (org, revision)
);
alter table sandbox_receipts enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='growth'
    and tablename='sandbox_receipts' and policyname='supplier_owner') then
    create policy supplier_owner on sandbox_receipts for all to growth_runtime
      using (org=nullif(current_setting('growth.org',true),'')::int
             and current_setting('growth.role',true)='owner');
  end if;
end $$;
grant select, insert on sandbox_receipts to growth_runtime;
commit;
