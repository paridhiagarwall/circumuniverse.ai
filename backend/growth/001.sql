begin;
create schema if not exists growth;
set local search_path=growth;
create table if not exists organizations(
 id serial primary key, name text unique not null, city text not null,
 kind text not null check(kind in ('supplier','buyer','platform')),
 status text default 'pending' not null, bio text, plan text default 'Free' not null, ends timestamptz, revision int default 0 not null);
create unique index if not exists org_name on organizations(lower(name));
create table if not exists members(
 id serial primary key, email text unique not null, hash text not null, org int not null references organizations, role text not null);
create table if not exists sessions(
 digest text primary key, member int not null references members, expires timestamptz default now()+interval '8 hours');
create table if not exists listings(
 id serial primary key, org int references organizations not null, title text not null, category text not null,
 details text not null, price int not null check(price>0), minimum int not null check(minimum>0), visible boolean default true,
 unique(org,title),unique(id,org));
create table if not exists campaigns(
 id serial primary key, org int not null, listing int not null, foreign key(listing,org) references listings(id,org),
 objective text not null, audience text not null, days int not null, budget int not null check(budget>0),
 proposal text, status text default 'requested', started timestamptz, spend int default 0 check(spend between 0 and budget),
 unique(id,listing));
create table if not exists leads(
 id serial primary key, buyer int references organizations not null, listing int references listings not null,
 contact int references members not null, note text not null, qualified boolean default false, campaign int, foreign key(campaign,listing) references campaigns(id,listing),
 unique(buyer,listing));
create table if not exists requests(
 id serial primary key, buyer int not null references organizations, title text not null, qty int not null check(qty>0), status text default 'open');
create table if not exists quotes(
 id serial primary key, request int not null references requests, supplier int not null references organizations,
 total int not null check(total>0), terms text not null, expires timestamptz not null, unique(request,supplier),unique(id,request));
create table if not exists orders(
 id serial primary key, request int unique not null, quote int unique not null, foreign key(quote,request) references quotes(id,request), created timestamptz default now());
create table if not exists payments(
 id serial primary key, org int not null references organizations, plan text not null, amount int not null,
 revision int not null, outcome text not null, created timestamptz default now(),unique(org,revision));
create table if not exists events(
 id serial primary key, actor int references members, org int references organizations, action text not null, target int, created timestamptz default now());
create index if not exists leads_listing on leads(listing);
create index if not exists requests_buyer on requests(buyer);
create index if not exists quotes_supplier on quotes(supplier);
create index if not exists campaigns_org on campaigns(org);
create index if not exists events_org on events(org,id);
create or replace view catalog as
 select l.*, (select c.id from campaigns c where c.listing=l.id and c.status='active' and c.started+c.days*interval '1 day'>now() order by c.id desc limit 1) campaign
 from listings l join organizations o on l.org=o.id
 join (select id, row_number() over(partition by org order by id) as slot from listings where visible) ranked on ranked.id=l.id
 where o.status='verified' and ranked.slot <=
 case when o.ends>now() and o.plan='Scale' then 100 when o.ends>now() and o.plan='Pro' then 20 else 2 end;
commit;
