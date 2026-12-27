begin;
set local search_path=growth;
alter table provider_settlements add column if not exists period_start timestamptz;
alter table provider_settlements add column if not exists invoice_id text;
do $$begin
 if not exists(select from pg_constraint where conrelid='provider_settlements'::regclass and conname='provider_period_valid') then
  alter table provider_settlements add constraint provider_period_valid check(period_start is null or period_start<period_end);
 end if;
 if not exists(select from pg_constraint where conrelid='provider_settlements'::regclass and conname='provider_invoice_valid') then
  alter table provider_settlements add constraint provider_invoice_valid check(invoice_id is null or invoice_id ~ '^inv_[A-Za-z0-9]{1,100}$');
 end if;
end$$;
create unique index if not exists provider_settlement_invoice on provider_settlements(invoice_id) where invoice_id is not null;
alter table provider_intents add column if not exists review_required boolean not null default false;
create table if not exists provider_reviews(
 id uuid primary key,org integer not null references organizations,intent uuid not null references provider_intents,
 requester integer not null references members,client_key uuid not null,
 kind text not null check(kind in ('cancellation','refund')),payment_id text references provider_settlements(payment_id),
 reason text not null check(length(reason) between 1 and 300),
 state text not null default 'pending' check(state in ('pending','reviewed')),
 reviewer integer references members,review_note text check(length(review_note) between 1 and 300),
 created timestamptz not null default now(),reviewed timestamptz,
 unique(org,client_key),check((kind='cancellation' and payment_id is null) or (kind='refund' and payment_id is not null)),
 check((state='pending' and reviewer is null and review_note is null and reviewed is null) or
       (state='reviewed' and reviewer is not null and review_note is not null and reviewed is not null))
);
create unique index if not exists provider_review_pending on provider_reviews(intent,kind,coalesce(payment_id,'')) where state='pending';
alter table provider_reviews enable row level security;
alter table provider_reviews force row level security;
revoke all on provider_reviews from public,growth_runtime,growth_auth,growth_delivery,growth_payments;
grant select on provider_reviews to growth_runtime;
grant insert(id,org,intent,requester,client_key,kind,payment_id,reason) on provider_reviews to growth_runtime;
grant update(state,reviewer,review_note,reviewed) on provider_reviews to growth_runtime;
drop policy if exists review_read on provider_reviews;
create policy review_read on provider_reviews for select to growth_runtime using((org=tenant_id() and actor_role()='owner') or actor_role()='admin');
drop policy if exists review_request on provider_reviews;
create policy review_request on provider_reviews for insert to growth_runtime with check(
 org=tenant_id() and actor_role()='owner' and requester=session_user_id() and
 exists(select from provider_intents i where i.id=intent and i.org=tenant_id() and i.state in ('ready','closed')) and
 (kind='cancellation' or exists(select from provider_settlements s where s.payment_id=provider_reviews.payment_id and s.intent=provider_reviews.intent))
);
drop policy if exists review_decide on provider_reviews;
create policy review_decide on provider_reviews for update to growth_runtime using(actor_role()='admin' and state='pending')
 with check(actor_role()='admin' and state='reviewed' and reviewer=session_user_id());
create table if not exists provider_operations(
 id bigserial primary key,operation text not null check(operation in ('retry_event','bind_intent')),
 target text not null check(length(target) between 1 and 200),operator text not null check(length(operator) between 1 and 100),
 reason text not null check(length(reason) between 1 and 300),created timestamptz not null default now()
);
revoke all on provider_operations from public,growth_runtime,growth_auth,growth_delivery,growth_payments;
grant select,insert on provider_operations to growth_payments;
grant usage on sequence provider_operations_id_seq to growth_payments;
commit;
