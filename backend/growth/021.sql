begin;
set local search_path=growth;
-- Website totals per day. No visitor, session, address or device is stored.
create table if not exists site_totals(
 day date not null default current_date, name text not null, page text not null, total int not null default 0,
 primary key(day,name,page));
alter table site_totals enable row level security;
revoke all on site_totals from public;
grant select on site_totals to growth_runtime;
drop policy if exists site_totals_read on site_totals;
create policy site_totals_read on site_totals for select to growth_runtime using(actor_role()='admin');
create or replace function count_site_event(event_name text,page_name text) returns void
 language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if event_name not in ('landing_page_viewed','hero_cta_clicked','marketplace_cta_clicked','product_demo_started','product_demo_completed',
  'solution_selected','pricing_viewed','pricing_plan_selected','roi_calculator_used','advertising_cta_clicked','signup_started')
  or page_name not in ('home','solutions','advertising','pricing','faq','about','legal') then
  raise exception 'Unknown site event' using errcode='22023'; end if;
 insert into site_totals(name,page,total) values(event_name,page_name,1)
 on conflict(day,name,page) do update set total=site_totals.total+1;
end$$;
revoke all on function count_site_event(text,text) from public;
grant execute on function count_site_event(text,text) to growth_runtime;
commit;
