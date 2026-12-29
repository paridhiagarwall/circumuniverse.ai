begin;
set local search_path=growth;
-- A buyer rates a supplier once per completed purchase order.
create table if not exists supplier_ratings(
 order_id int primary key references orders, buyer int not null references organizations,
 supplier int not null references organizations, stars int not null check(stars between 1 and 5),
 comment text not null default '' check(length(comment)<=500), created timestamptz not null default now());
alter table supplier_ratings enable row level security;
revoke all on supplier_ratings from public;
grant select,insert on supplier_ratings to growth_runtime;
drop policy if exists rating_read on supplier_ratings;
create policy rating_read on supplier_ratings for select to growth_runtime using(buyer=tenant_id() or supplier=tenant_id());
drop policy if exists rating_write on supplier_ratings;
create policy rating_write on supplier_ratings for insert to growth_runtime with check(
 buyer=tenant_id() and actor_role()='buyer' and exists(select from orders p join requests r on r.id=p.request join quotes q on q.id=p.quote
  where p.id=order_id and r.buyer=tenant_id() and q.supplier=supplier_ratings.supplier));
create or replace function supplier_score(i int) returns table(average numeric,total int)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select round(avg(stars),1),count(*)::int from supplier_ratings where supplier=i$$;
revoke all on function supplier_score(int) from public;
grant execute on function supplier_score(int) to growth_runtime;
create table if not exists saved_suppliers(
 org int not null references organizations, supplier int not null references organizations, primary key(org,supplier));
alter table saved_suppliers enable row level security;
revoke all on saved_suppliers from public;
grant select,insert,delete on saved_suppliers to growth_runtime;
drop policy if exists saved_scope on saved_suppliers;
create policy saved_scope on saved_suppliers to growth_runtime
 using(org=tenant_id() and actor_role()='buyer') with check(org=tenant_id() and actor_role()='buyer');
commit;
