begin;
set local search_path=growth;
-- Customer engagement: product events, facts, segments and journeys. Nothing here can leave the database.
-- One value per threshold. An operator changes a row here, never the code.
create table if not exists engage_settings(key text primary key, value int not null, note text not null);
insert into engage_settings values
 ('daily_cap',2,'Guidance messages per organization per day'),
 ('quiet_from',21,'Quiet hours start, Asia/Kolkata hour'),
 ('quiet_to',8,'Quiet hours end, Asia/Kolkata hour. Equal to quiet_from means no quiet hours'),
 ('step_limit',200,'Steps in one run before the engine stops it'),
 ('segment_minutes',15,'Minutes between checks of one segment trigger'),
 ('retention_days',180,'Days to keep product events and finished runs'),
 ('inactive_days',14,'Days without activity that lower the health score'),
 ('dormant_days',30,'Days without activity that make a customer dormant'),
 ('answer_hours',48,'Hours an inquiry may wait before it lowers the health score'),
 ('healthy_from',70,'Lowest healthy score'),
 ('risk_below',40,'Scores below this are at risk') on conflict do nothing;
create or replace function setting(k text) returns int language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select value from engage_settings where key=k$$;

-- Older rows get the earliest time that the database knows.
alter table organizations add column if not exists created timestamptz;
update organizations o set created=coalesce(least((select min(e.created) from events e where e.org=o.id),(select r.submitted from reviews r where r.org=o.id)),now()) where created is null;
alter table organizations alter column created set default now(), alter column created set not null;
create index if not exists listings_org on listings(org);
create index if not exists events_created on events(created);

create or replace function trusted_events() returns text[] language sql immutable set search_path=pg_catalog,pg_temp as $$select array[
 'signup_completed','email_verified','verification_submitted','business_verified','storefront_published','listing_published','inquiry_submitted','inquiry_received',
 'lead_qualified','quotation_submitted','quotation_accepted','order_created','subscription_started','subscription_upgraded','subscription_cancelled',
 'payment_failed','payment_recovered','campaign_requested','campaign_approved','campaign_completed']$$;
create or replace function client_events() returns text[] language sql immutable set search_path=pg_catalog,pg_temp as $$select array[
 'page_viewed','marketplace_searched','supplier_viewed','product_viewed','notification_opened','feedback_submitted']$$;
create or replace function workspace_pages() returns text[] language sql immutable set search_path=pg_catalog,pg_temp as $$select array[
 'Discover','Dashboard','Notifications','Requests','Leads','Orders','Storefront','Membership','Team','Campaigns','Pipeline','Contacts','Tasks','Products','Compare','Inbox','Preferences','Help','Account security']$$;
create table if not exists product_events(
 id bigserial primary key, name text not null, version int not null default 1, actor int references members, org int not null references organizations,
 at timestamptz not null default now(), source text not null check(source in ('server','client')),
 props jsonb not null default '{}' check(jsonb_typeof(props)='object' and length(props::text)<=300),
 dedupe text not null unique, handled timestamptz,
 constraint product_event_name check((source='server' and name=any(trusted_events())) or (source='client' and name=any(client_events()))));
create index if not exists product_events_org on product_events(org,name,at desc);
create index if not exists product_events_at on product_events(at);
-- The engine's durable position. A flag per event cannot skip a transaction that commits late, as a last-id cursor would.
create index if not exists product_events_open on product_events(id) where handled is null and source='server';

create or replace function record_event(event_name text,who int,member int,ref int,key text,happened timestamptz default now()) returns void
 language sql security definer set search_path=pg_catalog,growth,pg_temp as $$
 insert into product_events(name,actor,org,at,source,props,dedupe)
 select event_name,(select id from members where id=member and org=who),who,happened,'server',case when ref is null then '{}' else jsonb_build_object('ref',ref) end,key
 where who is not null on conflict(dedupe) do nothing$$;
create or replace function feed_product_events() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare wanted text; subject int:=new.org; begin
 wanted:=case new.action when 'user_registered' then 'signup_completed' when 'contact_confirmed' then 'email_verified'
  when 'business_verification_submitted' then 'verification_submitted' when 'product_published' then 'listing_published'
  when 'business_verified' then new.action when 'storefront_published' then new.action when 'inquiry_submitted' then new.action
  when 'lead_qualified' then new.action when 'quotation_submitted' then new.action when 'quotation_accepted' then new.action
  when 'order_created' then new.action when 'payment_failed' then new.action when 'subscription_cancelled' then new.action when 'campaign_requested' then new.action
  when 'campaign_approved' then new.action when 'campaign_completed' then new.action end;
 if wanted is null then return null; end if;
 -- Staff act for a customer here, so the event belongs to that customer.
 if wanted='business_verified' then subject:=new.target;
 elsif wanted like 'campaign_%' then select org into subject from campaigns where id=new.target;
 end if;
 perform record_event(wanted,subject,new.actor,new.target,
  case when wanted in ('payment_failed','subscription_cancelled') then wanted||':'||subject||':'||(select revision from organizations where id=subject) else 'event:'||new.id||':'||wanted end,new.created);
 if wanted='inquiry_submitted' then
  perform record_event('inquiry_received',l.org,null,new.target,'event:'||new.id||':inquiry_received',new.created) from leads d join listings l on l.id=d.listing where d.id=new.target;
 end if;
 return null;
end$$;
drop trigger if exists feed_product_events on events;
create trigger feed_product_events after insert on events for each row execute function feed_product_events();
-- Plan changes come from the organization row, so the local simulator and the payment worker report the same events.
-- The key holds the billing revision. An audit event about the same change therefore counts once.
-- The subscription migration (029) adds the trial column later, so it is read by name. A trial is not a subscription.
create or replace function on_trial(o organizations) returns boolean language sql stable set search_path=pg_catalog,growth,pg_temp as $$select coalesce((to_jsonb(o)->>'trial')::boolean,false)$$;
create or replace function feed_plan_events() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare before text:=plan_now(old.plan,old.ends,old.grace_until); after text:=plan_now(new.plan,new.ends,new.grace_until); wanted text; begin
 if on_trial(old) then before:='Free'; end if;
 if on_trial(new) then after:='Free'; end if;
 if old.grace_until is null and new.grace_until is not null then wanted:='payment_failed';
 elsif old.grace_until is not null and new.grace_until is null and after<>'Free' then wanted:='payment_recovered';
 elsif old.plan<>'Free' and not on_trial(old) and new.plan='Free' then wanted:='subscription_cancelled';
 elsif before='Free' and after<>'Free' then wanted:='subscription_started';
 elsif (select monthly from plan_catalog where code=after)>(select monthly from plan_catalog where code=before) then wanted:='subscription_upgraded';
 end if;
 if wanted is not null then perform record_event(wanted,new.id,session_user_id(),null,wanted||':'||new.id||':'||new.revision); end if;
 return null;
end$$;
drop trigger if exists feed_plan_events on organizations;
create trigger feed_plan_events after update of plan,ends,grace_until on organizations for each row execute function feed_plan_events();
-- Client events describe use of the interface. Repeats inside five minutes count once.
create or replace function track_use(event_name text,page text,ref int) returns void language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare who int:=tenant_id(); info jsonb:='{}'; begin
 if who is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if event_name is null or not event_name=any(client_events()) then raise exception 'Unknown event' using errcode='22023'; end if;
 -- Staff use is not measured.
 if exists(select from organizations where id=who and kind='platform') then return; end if;
 if event_name in ('page_viewed','feedback_submitted') then
  if page is null or not page=any(workspace_pages()) then raise exception 'Unknown page' using errcode='22023'; end if;
  info:=jsonb_build_object('page',page);
 elsif event_name<>'marketplace_searched' then
  if not coalesce(case event_name when 'supplier_viewed' then exists(select from directory where id=ref)
   when 'product_viewed' then exists(select from catalog where id=ref)
   else exists(select from notifications where id=ref and org=who) end,false) then raise exception 'Unknown record' using errcode='22023'; end if;
  info:=jsonb_build_object('ref',ref);
 end if;
 insert into product_events(name,actor,org,source,props,dedupe) values(event_name,session_user_id(),who,'client',info,
  'client:'||session_user_id()||':'||event_name||':'||coalesce(info->>'page',info->>'ref','')||':'||floor(extract(epoch from now())/300)) on conflict(dedupe) do nothing;
end$$;

create table if not exists engage_preferences(org int primary key references organizations, guidance boolean not null, member int references members, updated timestamptz not null default now());
create table if not exists onboarding_skips(member int primary key references members on delete cascade, at timestamptz not null default now());
-- Every step is read from records. Nobody can tick one by hand.
create or replace function onboarding_steps(who int,member_role text) returns table(step text,label text,page text,done boolean)
 language sql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
 select s.step,s.label,s.page,coalesce(s.done,false) from organizations o cross join lateral (values
  (1,'owner buyer','email','Confirm your email','Discover',o.status='verified' or exists(select from reviews r where r.org=who and r.confirmed is not null)),
  (2,'owner buyer','verification','Get your business verified','Discover',o.status='verified'),
  (3,'owner','storefront','Publish your storefront','Storefront',o.bio is not null),
  (4,'owner','listing','Publish your first listing','Storefront',exists(select from listings l where l.org=who and l.visible and l.removed is null)),
  (5,'buyer','supplier','Save or contact a supplier','Discover',exists(select from saved_suppliers s where s.org=who) or exists(select from leads d where d.buyer=who)),
  (6,'buyer','request','Publish your first request','Requests',exists(select from requests r where r.buyer=who)),
  (7,'sales','reply','Reply to an inquiry or send a quotation','Leads',exists(select from messages m where m.sender=who) or exists(select from quotes q where q.supplier=who)),
  (8,'sales','contact','Add a contact','Contacts',exists(select from contacts c where c.org=who and c.source in ('manual','import')))
 ) s(place,roles,step,label,page,done) where o.id=who and member_role=any(string_to_array(s.roles,' ')) order by s.place$$;

create or replace function org_facts(who int) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare o organizations%rowtype; f jsonb; seen timestamptz; room int; shown int; inquiries int:=0; waiting int:=0; late int:=0; asked int:=0; offers int:=0; bought int:=0; ads int;
 percent int; state text; trial timestamptz; idle int; score int:=100; why text[]:='{}'; stage text; begin
 select * into o from organizations where id=who and kind<>'platform';
 if not found then return null; end if;
 seen:=greatest(o.created,(select max(e.created) from events e where e.org=who and e.actor is not null and e.action<>'denied'),
  (select max(e.at) from product_events e where e.org=who and e.actor is not null));
 idle:=floor(extract(epoch from now()-seen)/86400);
 select count(*) into shown from listings where org=who and visible and removed is null;
 -- Migration 029 adds limits that staff can raise. Before it, the plan alone sets the limit.
 if to_regprocedure('growth.limit_of(int,text)') is not null then room:=limit_of(who,'listings');
 else select listings into room from plan_catalog where code=plan_now(o.plan,o.ends,o.grace_until); end if;
 if o.kind='supplier' then
  select count(*),count(*) filter(where open),count(*) filter(where open and since<now()-setting('answer_hours')*interval '1 hour') into inquiries,waiting,late from (
   select d.consent_at since,not d.qualified and coalesce((select x.stage='new' from deals x where x.lead=d.id),true)
    and not exists(select from messages m where m.lead=d.id and m.sender=who) open from leads d join listings l on l.id=d.listing where l.org=who) q;
  select count(*),count(p.id) into offers,bought from quotes q left join orders p on p.quote=q.id where q.supplier=who;
 else
  select count(*) into inquiries from leads where buyer=who;
  select count(*) into asked from requests where buyer=who;
  select count(*),count(p.id) into offers,bought from requests r join quotes q on q.request=r.id left join orders p on p.quote=q.id where r.buyer=who;
 end if;
 select count(*) into ads from campaigns where org=who;
 select round(100.0*count(*) filter(where done)/count(*)) into percent from onboarding_steps(who,case o.kind when 'supplier' then 'owner' else 'buyer' end);
 if on_trial(o) then trial:=o.ends; end if;
 -- A failed payment stays visible even while the paid period still runs.
 state:=case when trial>now() then 'trial' when o.grace_until>now() then 'grace' when o.plan='Free' or trial is not null then 'free' when o.ends>now() then 'active' else 'expired' end;
 if idle>=setting('dormant_days') then score:=score-40; why:=why||format('No activity for %s days',idle);
 elsif idle>=setting('inactive_days') then score:=score-20; why:=why||format('No activity for %s days',idle); end if;
 if late>0 then score:=score-least(30,late*10); why:=why||format('%s inquiries wait longer than %s hours for a reply',late,setting('answer_hours')); end if;
 if percent<100 then score:=score-round((100-percent)*0.2)::int; why:=why||format('Onboarding is %s%% complete',percent); end if;
 if state='grace' then score:=score-25; why:=why||'A payment failed and the grace period is running'::text;
 elsif state='expired' then score:=score-25; why:=why||'The paid plan ended without a renewal'::text; end if;
 if o.kind='supplier' and shown=0 then score:=score-15; why:=why||'No live listings'::text; end if;
 if o.status='suspended' then score:=0; why:=array['The account is suspended']; end if;
 score:=greatest(0,score);
 stage:=case when o.status='suspended' then 'suspended' when o.status<>'verified' then 'unverified' when idle>=setting('dormant_days') then 'dormant'
  when score<setting('risk_below') then 'at_risk' when (o.kind='supplier' and shown=0) or (o.kind='buyer' and inquiries+asked=0) then 'onboarding' else 'active' end;
 return jsonb_build_object('kind',o.kind,'status',o.status,'city',o.city,'plan',plan_now(o.plan,o.ends,o.grace_until),'billing',state,
  'trial_days_left',case when trial>now() then ceil(extract(epoch from trial-now())/86400) end,
  'days_since_signup',floor(extract(epoch from now()-o.created)/86400),'days_since_activity',idle,'listings',least(shown,room),'listing_room',greatest(0,room-shown),
  'inquiries',inquiries,'unanswered',waiting,'requests',asked,'quotations',offers,'orders',bought,'campaigns',ads,'onboarding',percent,
  'lifecycle',stage,'health',score,'reasons',to_jsonb(case when cardinality(why)=0 then array['No problems found'] else why end));
end$$;

-- The only fields that a rule can name.
create or replace function rule_fields() returns jsonb language sql immutable set search_path=pg_catalog,pg_temp as $$select '{
 "kind":{"label":"Business type","type":"text","choices":["supplier","buyer"]},
 "status":{"label":"Verification status","type":"text","choices":["pending","verified","rejected","suspended"]},
 "city":{"label":"City","type":"text"},
 "plan":{"label":"Plan","type":"text","choices":["Free","Starter","Pro","Scale","Enterprise"]},
 "billing":{"label":"Billing state","type":"text","choices":["free","trial","active","grace","expired"]},
 "trial_days_left":{"label":"Trial days left","type":"number"},
 "days_since_signup":{"label":"Days since signup","type":"number"},
 "days_since_activity":{"label":"Days since last activity","type":"number"},
 "listings":{"label":"Live listings","type":"number"},
 "listing_room":{"label":"Listings left in the plan","type":"number"},
 "inquiries":{"label":"Inquiries","type":"number"},
 "unanswered":{"label":"Unanswered inquiries","type":"number"},
 "requests":{"label":"Requests","type":"number"},
 "quotations":{"label":"Quotations","type":"number"},
 "orders":{"label":"Orders","type":"number"},
 "campaigns":{"label":"Campaigns","type":"number"},
 "onboarding":{"label":"Onboarding percent","type":"number"},
 "lifecycle":{"label":"Lifecycle stage","type":"text","choices":["unverified","onboarding","active","at_risk","dormant","suspended"]},
 "health":{"label":"Health score","type":"number"}}'::jsonb$$;
-- Returns the first problem in a rule, or null. Unknown keys are refused, so a rule can hold data only.
create or replace function rule_problem(rule jsonb,depth int default 1) returns text language plpgsql immutable set search_path=pg_catalog,growth,pg_temp as $$
declare part jsonb; list jsonb; found_problem text; kind text; op text:=rule->>'op'; begin
 if rule is null or jsonb_typeof(rule) is distinct from 'object' then return 'A rule must be a group or a condition'; end if;
 if depth>5 then return 'Use at most five levels of groups'; end if;
 if rule ?| array['all','any'] then
  if (select count(*) from jsonb_object_keys(rule))<>1 then return 'A group holds only conditions'; end if;
  list:=coalesce(rule->'all',rule->'any');
  if jsonb_typeof(list) is distinct from 'array' or jsonb_array_length(list) not between 1 and 20 then return 'A group needs 1 to 20 conditions'; end if;
  for part in select * from jsonb_array_elements(list) loop
   found_problem:=rule_problem(part,depth+1);
   if found_problem is not null then return found_problem; end if;
  end loop;
  return null;
 end if;
 if rule ? 'event' then
  if exists(select from jsonb_object_keys(rule) k where k not in ('event','op','days')) or jsonb_typeof(rule->'event')<>'string'
   or not (rule->>'event')=any(trusted_events()||client_events()) then return 'Unknown event in a condition'; end if;
  if op is null or op not in ('did','did_not') then return 'Unknown comparison'; end if;
  if jsonb_typeof(rule->'days') is distinct from 'number' or (rule->>'days') !~ '^[0-9]{1,3}$' or (rule->>'days')::int not between 1 and 180 then return 'Use 1 to 180 days'; end if;
  return null;
 end if;
 if exists(select from jsonb_object_keys(rule) k where k not in ('field','op','value')) or jsonb_typeof(rule->'field') is distinct from 'string'
  or not rule_fields() ? (rule->>'field') then return 'Unknown field in a condition'; end if;
 kind:=rule_fields()->(rule->>'field')->>'type';
 if op is null or not op=any(case kind when 'number' then array['is','is_not','more_than','less_than'] else array['is','is_not','contains'] end) then return 'Unknown comparison for '||(rule->>'field'); end if;
 if jsonb_typeof(rule->'value') is distinct from (case kind when 'number' then 'number' else 'string' end) or length(rule->>'value') not between 1 and 100 then return 'Check the value for '||(rule->>'field'); end if;
 return null;
end$$;
-- Plain comparisons only. Values never become SQL or a pattern.
create or replace function rule_match(rule jsonb,facts jsonb,who int) returns boolean language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare part jsonb; fact text; wanted text; hit boolean; begin
 if rule ? 'all' then
  for part in select * from jsonb_array_elements(rule->'all') loop if not rule_match(part,facts,who) then return false; end if; end loop;
  return true;
 elsif rule ? 'any' then
  for part in select * from jsonb_array_elements(rule->'any') loop if rule_match(part,facts,who) then return true; end if; end loop;
  return false;
 elsif rule ? 'event' then
  hit:=exists(select from product_events where org=who and name=rule->>'event' and at>now()-(rule->>'days')::int*interval '1 day');
  return hit=(rule->>'op'='did');
 end if;
 fact:=facts->>(rule->>'field'); wanted:=rule->>'value';
 return coalesce(case rule->>'op'
  when 'is' then case when jsonb_typeof(rule->'value')='number' then fact::numeric=wanted::numeric else lower(fact)=lower(wanted) end
  when 'is_not' then case when jsonb_typeof(rule->'value')='number' then fact::numeric is distinct from wanted::numeric else lower(fact) is distinct from lower(wanted) end
  when 'more_than' then fact::numeric>wanted::numeric when 'less_than' then fact::numeric<wanted::numeric
  when 'contains' then position(lower(wanted) in lower(fact))>0 end,false);
end$$;

create table if not exists segments(
 id serial primary key, name text not null check(length(name) between 1 and 80), kind text not null check(kind in ('dynamic','static')),
 rule jsonb, orgs int[], version int not null default 1, author int references members, updated timestamptz not null default now(),
 check((kind='dynamic')=(rule is not null) and (kind='static')=(orgs is not null)), check(cardinality(orgs)<=500));
create unique index if not exists segments_name on segments(lower(name));
create table if not exists segment_versions(
 segment int not null references segments, version int not null, name text not null, rule jsonb, orgs int[], total int not null,
 author int references members, at timestamptz not null default now(), primary key(segment,version));
create or replace function segment_orgs(want_rule jsonb,want_orgs int[]) returns setof int language sql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
 select o.id from organizations o where o.kind<>'platform' and case when want_orgs is not null then o.id=any(want_orgs) else rule_match(want_rule,org_facts(o.id),o.id) end$$;
create or replace function segment_preview(want_rule jsonb,want_orgs int[]) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare problem text; begin
 if not staff_can('engage.read') then raise exception 'Access denied' using errcode='42501'; end if;
 if want_orgs is null then problem:=rule_problem(want_rule); if problem is not null then raise exception '%',problem using errcode='22023'; end if; end if;
 return (with hit as materialized (select o.id,o.name from segment_orgs(want_rule,want_orgs) s join organizations o on o.id=s)
  select jsonb_build_object('total',(select count(*) from hit),'sample',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,name from hit order by name,id limit 20) x),'[]')));
end$$;
create or replace function save_segment(which int,title text,want_kind text,want_rule jsonb,want_orgs int[],expected int) returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare s segments%rowtype; amount int; problem text; begin
 if not staff_can('engage.write') then raise exception 'Access denied' using errcode='42501'; end if;
 if want_kind='dynamic' then problem:=rule_problem(want_rule); want_orgs:=null;
 elsif want_kind='static' then want_rule:=null;
  select array_agg(distinct o.id) into want_orgs from organizations o where o.id=any(want_orgs) and o.kind<>'platform';
  problem:=case when want_orgs is null then 'Choose at least one organization' when cardinality(want_orgs)>500 then 'A list holds up to 500 organizations' end;
 else problem:='Choose a rule or a list'; end if;
 if problem is not null then raise exception '%',problem using errcode='22023'; end if;
 if which is null then insert into segments(name,kind,rule,orgs,author) values(title,want_kind,want_rule,want_orgs,session_user_id()) returning * into s;
 else
  update segments set name=title,kind=want_kind,rule=want_rule,orgs=want_orgs,version=version+1,author=session_user_id(),updated=now() where id=which and version=expected returning * into s;
  if not found then return null; end if;
 end if;
 select count(*) into amount from segment_orgs(s.rule,s.orgs);
 insert into segment_versions(segment,version,name,rule,orgs,total,author) values(s.id,s.version,s.name,s.rule,s.orgs,amount,session_user_id());
 return jsonb_build_object('id',s.id,'version',s.version,'total',amount);
end$$;

create table if not exists journeys(
 id serial primary key, name text not null check(length(name) between 1 and 80), status text not null default 'draft' check(status in ('draft','published','paused','archived')),
 graph jsonb not null check(jsonb_typeof(graph)='object' and length(graph::text)<=100000), revision int not null default 1, version int,
 template text unique, author int references members, updated timestamptz not null default now(), live_since timestamptz, checked timestamptz,
 check((version is null)=(live_since is null)), check(status in ('draft','archived') or version is not null));
create table if not exists journey_versions(
 journey int not null references journeys, version int not null, graph jsonb not null, publisher int references members, at timestamptz not null default now(), primary key(journey,version));
create or replace function keep_version() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin raise exception 'A published version cannot change' using errcode='23514'; end$$;
drop trigger if exists keep_version on journey_versions;
create trigger keep_version before update or delete on journey_versions for each row execute function keep_version();
create table if not exists journey_runs(
 id bigserial primary key, journey int not null, version int not null, foreign key(journey,version) references journey_versions, org int not null references organizations,
 cause text not null, state text not null default 'active' check(state in ('active','done','exited','failed')), node text not null, waiting boolean not null default false,
 due timestamptz not null default now(), steps int not null default 0, attempts int not null default 0 check(attempts between 0 and 5), reason text,
 started timestamptz not null default now(), finished timestamptz, unique(journey,org,cause), check((state='active')=(finished is null)));
create unique index if not exists journey_runs_live on journey_runs(journey,org) where state='active';
create index if not exists journey_runs_due on journey_runs(due) where state='active';
create index if not exists journey_runs_finished on journey_runs(finished) where finished is not null;
create table if not exists journey_steps(
 id bigserial primary key, run bigint not null references journey_runs on delete cascade, node text not null, type text not null, outcome text not null, at timestamptz not null default now());
create index if not exists journey_steps_run on journey_steps(run,id);
create table if not exists journey_members(journey int not null references journeys, org int not null references organizations, since timestamptz not null default now(), primary key(journey,org));
create table if not exists follow_ups(
 id serial primary key, org int not null references organizations, run bigint references journey_runs on delete set null, title text not null check(length(title) between 1 and 200),
 created timestamptz not null default now(), done timestamptz, closer int references members, check((done is null)=(closer is null)));
create index if not exists follow_ups_open on follow_ups(created) where done is null;
-- External channels are listed so the interface can show them. No code sends through them, and the check keeps them off.
create table if not exists engage_channels(name text primary key, enabled boolean not null, check(enabled=(name='in_app')));
insert into engage_channels values('in_app',true),('email',false),('whatsapp',false),('push',false) on conflict do nothing;
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check(kind in ('inquiry','quote','order','message','guidance')) not valid;
alter table notifications add column if not exists body text check(length(body)<=500);
alter table notifications add column if not exists page text;
create index if not exists notifications_guidance on notifications(org,created) where kind='guidance';

create or replace function graph_problems(g jsonb) returns text[] language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare p text[]:='{}'; n jsonb; t jsonb:=g->'trigger'; ids text[]:='{}'; code text; kind text; link text; target text; sources text[]:='{}'; targets text[]:='{}'; waits text[]:='{}';
 reach text[]; more text[]; remaining text[]; begin
 if jsonb_typeof(g) is distinct from 'object' or jsonb_typeof(g->'nodes') is distinct from 'array' then return array['The journey has no steps']; end if;
 if jsonb_array_length(g->'nodes') not between 1 and 50 then return array['Use 1 to 50 steps']; end if;
 for n in select * from jsonb_array_elements(g->'nodes') loop
  if jsonb_typeof(n) is distinct from 'object' or jsonb_typeof(n->'id') is distinct from 'string' or (n->>'id') !~ '^[a-z0-9_-]{1,20}$' then return array['A step has no valid id']; end if;
  if (n->>'id')=any(ids) then return array['Two steps share the id '||(n->>'id')]; end if;
  ids:=ids||(n->>'id');
 end loop;
 if jsonb_typeof(t) is distinct from 'object' then p:=p||'Choose a trigger'::text;
 else
  kind:=t->>'type';
  if kind='event' then
   if jsonb_typeof(t->'event') is distinct from 'string' or not (t->>'event')=any(trusted_events()) then p:=p||'Choose a known trigger event'::text; end if;
  elsif kind='segment' then
   if jsonb_typeof(t->'segment') is distinct from 'number' or (t->>'segment') !~ '^[0-9]{1,9}$' then p:=p||'Choose a segment'::text;
   elsif not exists(select from segments where id=(t->>'segment')::int) then p:=p||'The segment does not exist'::text; end if;
  elsif kind='daily' then
   if jsonb_typeof(t->'hour') is distinct from 'number' or (t->>'hour') !~ '^([0-9]|1[0-9]|2[0-3])$' then p:=p||'Choose an hour from 0 to 23'::text; end if;
  else p:=p||'Choose a trigger'::text; end if;
  if coalesce(jsonb_typeof(t->'rule'),'null')<>'null' and rule_problem(t->'rule') is not null then p:=p||('Trigger filter: '||rule_problem(t->'rule')); end if;
  if coalesce(jsonb_typeof(t->'once'),'boolean')<>'boolean' or coalesce(jsonb_typeof(t->'current'),'boolean')<>'boolean' then p:=p||'Check the entry options'::text; end if;
  if t ? 'wait_days' and (jsonb_typeof(t->'wait_days')<>'number' or (t->>'wait_days') !~ '^[0-9]{1,3}$' or (t->>'wait_days')::int>365) then p:=p||'Use 0 to 365 days between entries'::text; end if;
 end if;
 if coalesce(jsonb_typeof(g->'exit'),'null')<>'null' and rule_problem(g->'exit') is not null then p:=p||('Exit rule: '||rule_problem(g->'exit')); end if;
 if jsonb_typeof(g->'start') is distinct from 'string' or not (g->>'start')=any(ids) then p:=p||'Choose the first step'::text; end if;
 for n in select * from jsonb_array_elements(g->'nodes') loop
  code:=n->>'id'; kind:=coalesce(n->>'type','');
  if kind not in ('delay','condition','message','task','exit') then p:=p||format('Step %s has an unknown type',code); continue; end if;
  if kind='delay' then
   waits:=waits||code;
   if jsonb_typeof(n->'hours') is distinct from 'number' or (n->>'hours') !~ '^[0-9]{1,4}$' or (n->>'hours')::int not between 1 and 2160 then p:=p||format('Step %s needs a delay of 1 to 2160 hours',code); end if;
  elsif kind='condition' then
   if rule_problem(n->'rule') is not null then p:=p||format('Step %s: %s',code,rule_problem(n->'rule')); end if;
  elsif kind in ('message','task') then
   if jsonb_typeof(n->'title') is distinct from 'string' or length(trim(n->>'title')) not between 1 and 120 then p:=p||format('Step %s needs a title of up to 120 characters',code); end if;
   if kind='message' then
    if jsonb_typeof(n->'body') is distinct from 'string' or length(trim(n->>'body')) not between 1 and 500 then p:=p||format('Step %s needs a text of up to 500 characters',code); end if;
    if not coalesce((n->>'page')=any(workspace_pages()),false) then p:=p||format('Step %s needs a known page',code); end if;
    if n ? 'channel' and n->>'channel' is distinct from 'in_app' then p:=p||format('Step %s uses a channel that is turned off',code); end if;
   end if;
  end if;
  foreach link in array case kind when 'condition' then array['yes','no'] when 'exit' then array[]::text[] else array['next'] end loop
   target:=case when jsonb_typeof(n->link)='string' then n->>link end;
   if target is null then p:=p||format('Step %s has no link for "%s"',code,link);
   elsif not target=any(ids) then p:=p||format('Step %s links to a step that does not exist',code);
   else sources:=sources||code; targets:=targets||target; end if;
  end loop;
 end loop;
 if cardinality(p)>0 then return p; end if;
 reach:=array[g->>'start'];
 loop
  select array_agg(distinct e.t) into more from unnest(sources,targets) e(s,t) where e.s=any(reach) and not e.t=any(reach);
  exit when more is null; reach:=reach||more;
 end loop;
 select p||coalesce(array_agg(format('Step %s cannot be reached',x) order by x),'{}') into p from unnest(ids) x where not x=any(reach);
 -- Remove steps that lead nowhere until nothing changes. What remains is a loop without a delay.
 select coalesce(array_agg(x),'{}') into remaining from unnest(ids) x where not x=any(waits);
 loop
  select array_agg(x) into more from unnest(remaining) x where not exists(select from unnest(sources,targets) e(s,t) where e.s=x and e.t=any(remaining));
  exit when more is null;
  select coalesce(array_agg(x),'{}') into remaining from unnest(remaining) x where not x=any(more);
 end loop;
 if cardinality(remaining)>0 then p:=p||'A loop needs a delay step'::text; end if;
 return p;
end$$;

create or replace function change_journey(which int,action text,expected int) returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare j journeys%rowtype; problems text[]; before jsonb; next_version int; begin
 select * into j from journeys where id=which for update;
 if not staff_can(case when action='pause' or (action='archive' and j.version is null) then 'engage.write' else 'engage.publish' end) then raise exception 'Access denied' using errcode='42501'; end if;
 if j.id is null then return null; end if;
 if action='publish' then
  if j.revision is distinct from expected or j.status='archived' then return null; end if;
  problems:=graph_problems(j.graph);
  if cardinality(problems)>0 then raise exception '%',array_to_string(problems,'. ') using errcode='22023'; end if;
  select graph into before from journey_versions where journey=which and version=j.version;
  next_version:=coalesce(j.version,0)+1;
  insert into journey_versions(journey,version,graph,publisher) values(which,next_version,j.graph,session_user_id());
  update journeys set status='published',version=next_version,live_since=case when before->'trigger' is not distinct from j.graph->'trigger' then live_since else now() end,
   checked=case when before->'trigger' is not distinct from j.graph->'trigger' then checked end,updated=now() where id=which;
  -- Entry means joining after publication, unless the journey also asks for current members.
  if before->'trigger' is distinct from j.graph->'trigger' then
   delete from journey_members where journey=which;
   if j.graph#>>'{trigger,type}'='segment' and not coalesce((j.graph#>>'{trigger,current}')::boolean,false) then
    insert into journey_members(journey,org) select which,x from segments s, segment_orgs(s.rule,s.orgs) x where s.id=(j.graph#>>'{trigger,segment}')::int;
   end if;
  end if;
  return jsonb_build_object('ok',true,'version',next_version);
 elsif action='pause' and j.status='published' then update journeys set status='paused',updated=now() where id=which;
 elsif action='resume' and j.status='paused' then update journeys set status='published',updated=now() where id=which;
 elsif action='archive' and j.status<>'archived' then
  update journeys set status='archived',updated=now() where id=which;
  update journey_runs set state='exited',finished=now(),reason='The journey was archived' where journey=which and state='active';
 else return null; end if;
 return '{"ok":true}';
end$$;

-- Follows the saved draft for one organization with today's facts. Writes nothing.
create or replace function test_journey(which int,who int) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare g jsonb; f jsonb:=org_facts(who); n jsonb; code text; path jsonb:='[]'; said text; follow text; problems text[]; begin
 if not staff_can('engage.write') then raise exception 'Access denied' using errcode='42501'; end if;
 select graph into g from journeys where id=which;
 if g is null or f is null then return null; end if;
 problems:=graph_problems(g);
 if cardinality(problems)>0 then raise exception '%',array_to_string(problems,'. ') using errcode='22023'; end if;
 if jsonb_typeof(g#>'{trigger,rule}')='object' and not rule_match(g#>'{trigger,rule}',f,who) then return jsonb_build_object('path',path,'end','The trigger filter keeps this organization out'); end if;
 code:=g->>'start';
 for turn in 1..50 loop
  if jsonb_typeof(g->'exit')='object' and rule_match(g->'exit',f,who) then return jsonb_build_object('path',path,'end','The exit rule matches'); end if;
  select x into n from jsonb_array_elements(g->'nodes') x where x->>'id'=code;
  follow:=n->>'next';
  case n->>'type' when 'delay' then said:=format('Waits %s hours',n->>'hours');
   when 'condition' then if rule_match(n->'rule',f,who) then said:='Yes'; follow:=n->>'yes'; else said:='No'; follow:=n->>'no'; end if;
   when 'message' then said:=case when coalesce((select guidance from engage_preferences where org=who),true) then 'Would send: '||(n->>'title') else 'Skipped: guidance is off' end;
   when 'task' then said:='Would add a follow-up: '||(n->>'title');
   else said:='Ends'; end case;
  path:=path||jsonb_build_object('node',code,'type',n->>'type','result',said);
  if n->>'type'='exit' then return jsonb_build_object('path',path,'end','Finished'); end if;
  code:=follow;
 end loop;
 return jsonb_build_object('path',path,'end','Stopped after 50 steps of a repeating loop');
end$$;

-- The caller holds the organization lock.
create or replace function enrol(j journeys,g jsonb,who int,why text) returns int language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare t jsonb:=g->'trigger'; made int; begin
 if exists(select from journey_runs r where r.journey=j.id and r.org=who and (coalesce((t->>'once')::boolean,false) or r.started>now()-coalesce((t->>'wait_days')::int,0)*interval '1 day')) then return 0; end if;
 if jsonb_typeof(t->'rule')='object' and not rule_match(t->'rule',org_facts(who),who) then return 0; end if;
 insert into journey_runs(journey,version,org,cause,node) values(j.id,j.version,who,why,g->>'start') on conflict do nothing;
 get diagnostics made=row_count; return made;
end$$;
-- Moves one run until it waits or ends. The caller holds the run and organization locks. An error undoes the whole move.
create or replace function advance_run(r journey_runs,g jsonb) returns text language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare n jsonb; f jsonb; said text; local_now timestamp:=now() at time zone 'Asia/Kolkata'; hour int:=extract(hour from now() at time zone 'Asia/Kolkata');
 q_from int:=setting('quiet_from'); q_to int:=setting('quiet_to'); sent int:=0; ending text; why text; begin
 loop
  select x into n from jsonb_array_elements(g->'nodes') x where x->>'id'=r.node;
  if n is null then raise exception 'Missing step' using errcode='P0002'; end if;
  f:=org_facts(r.org);
  if f->>'status'='suspended' then ending:='exited'; why:='The account is suspended';
  elsif jsonb_typeof(g->'exit')='object' and rule_match(g->'exit',f,r.org) then ending:='exited'; why:='The exit rule matched';
  elsif r.steps>=setting('step_limit') then ending:='failed'; why:='Step limit reached';
  elsif n->>'type'='exit' then ending:='done'; why:='Finished'; end if;
  if ending is not null then
   update journey_runs set state=ending,reason=why,finished=now(),node=r.node,steps=r.steps,waiting=false,attempts=0 where id=r.id;
   return ending||':'||sent;
  end if;
  said:=null;
  case n->>'type'
   when 'delay' then
    if not r.waiting then
     update journey_runs set node=r.node,steps=r.steps,waiting=true,attempts=0,reason=null,due=now()+(n->>'hours')::int*interval '1 hour' where id=r.id;
     return 'active:'||sent;
    end if;
    r.waiting:=false; said:='Waited '||(n->>'hours')||' hours'; r.node:=n->>'next';
   when 'condition' then
    if rule_match(n->'rule',f,r.org) then said:='Yes'; r.node:=n->>'yes'; else said:='No'; r.node:=n->>'no'; end if;
   when 'message' then
    if not coalesce((select guidance from engage_preferences where org=r.org),true) then said:='Skipped: guidance is off';
    elsif (q_from<q_to and hour>=q_from and hour<q_to) or (q_from>q_to and (hour>=q_from or hour<q_to)) then
     update journey_runs set node=r.node,steps=r.steps,attempts=0,reason=null,due=(date_trunc('day',local_now)+q_to*interval '1 hour'+case when hour>=q_to then interval '1 day' else interval '0' end) at time zone 'Asia/Kolkata' where id=r.id;
     return 'active:'||sent;
    elsif (select count(*) from notifications where org=r.org and kind='guidance' and created>=date_trunc('day',local_now) at time zone 'Asia/Kolkata')>=setting('daily_cap') then
     update journey_runs set node=r.node,steps=r.steps,attempts=0,reason=null,due=(date_trunc('day',local_now)+interval '1 day') at time zone 'Asia/Kolkata' where id=r.id;
     return 'active:'||sent;
    else
     insert into notifications(org,kind,subject,body,page) values(r.org,'guidance',trim(n->>'title')||': '||trim(n->>'body'),trim(n->>'body'),n->>'page');
     said:='Sent'; sent:=sent+1;
    end if;
    r.node:=n->>'next';
   when 'task' then
    insert into follow_ups(org,run,title) values(r.org,r.id,trim(n->>'title'));
    said:='Added a follow-up'; r.node:=n->>'next';
  end case;
  insert into journey_steps(run,node,type,outcome) values(r.id,n->>'id',n->>'type',said);
  r.steps:=r.steps+1;
 end loop;
end$$;
create or replace function run_engagement(batch int default 100) returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare e product_events%rowtype; j journeys%rowtype; r journey_runs%rowtype; g jsonb; who int; complete boolean; code text; result text; pause int; inside int[];
 handled_n int:=0; enrolled int:=0; moved int:=0; sent int:=0; failed int:=0; pruned int; today date:=(now() at time zone 'Asia/Kolkata')::date; begin
 if batch is null or batch not between 1 and 1000 then raise exception 'Use a batch of 1 to 1000' using errcode='22023'; end if;
 -- A busy organization is left for the next pass. Waiting here could deadlock two workers.
 for e in select * from product_events where handled is null and source='server' order by id limit batch for update skip locked loop
  continue when not pg_try_advisory_xact_lock(741744,e.org);
  for j in select * from journeys x where x.status='published' and x.live_since<=e.at loop
   select graph into g from journey_versions where journey=j.id and version=j.version;
   if g#>>'{trigger,type}'='event' and g#>>'{trigger,event}'=e.name then enrolled:=enrolled+enrol(j,g,e.org,'event:'||e.id); end if;
  end loop;
  update product_events set handled=now() where id=e.id;
  handled_n:=handled_n+1;
 end loop;
 for j in select * from journeys where status='published' and (checked is null or checked<now()-setting('segment_minutes')*interval '1 minute') for no key update skip locked loop
  select graph into g from journey_versions where journey=j.id and version=j.version;
  complete:=true;
  if g#>>'{trigger,type}'='segment' then
   select coalesce(array_agg(x),'{}') into inside from segments s, segment_orgs(s.rule,s.orgs) x where s.id=(g#>>'{trigger,segment}')::int;
   delete from journey_members m where m.journey=j.id and not m.org=any(inside);
   for who in select x from unnest(inside) x where not exists(select from journey_members m where m.journey=j.id and m.org=x) order by 1 loop
    if not pg_try_advisory_xact_lock(741744,who) then complete:=false; continue; end if;
    insert into journey_members(journey,org) values(j.id,who);
    enrolled:=enrolled+enrol(j,g,who,'segment:'||extract(epoch from now()));
   end loop;
  elsif g#>>'{trigger,type}'='daily' then
   -- "checked" holds the last finished daily pass, so a missed hour still runs later the same day.
   continue when (j.checked at time zone 'Asia/Kolkata')::date=today or extract(hour from now() at time zone 'Asia/Kolkata')<(g#>>'{trigger,hour}')::int;
   for who in select id from organizations where kind<>'platform' and status='verified' order by id loop
    if not pg_try_advisory_xact_lock(741744,who) then complete:=false; continue; end if;
    enrolled:=enrolled+enrol(j,g,who,'day:'||today);
   end loop;
  else continue; end if;
  if complete then update journeys set checked=now() where id=j.id; end if;
 end loop;
 for r in select x.* from journey_runs x join journeys y on y.id=x.journey where x.state='active' and x.due<=now() and y.status='published' order by x.due,x.id limit batch for update of x skip locked loop
  continue when not pg_try_advisory_xact_lock(741744,r.org);
  begin
   select graph into g from journey_versions where journey=r.journey and version=r.version;
   result:=advance_run(r,g);
   moved:=moved+1; sent:=sent+split_part(result,':',2)::int;
   if result like 'failed%' then failed:=failed+1; end if;
  exception when others then
   -- The code is kept, never the message, because a message can hold customer data.
   get stacked diagnostics code=returned_sqlstate;
   pause:=2^(r.attempts+1);
   update journey_runs set attempts=attempts+1,reason='Error '||code,due=now()+pause*interval '1 minute',
    state=case when attempts+1>=5 then 'failed' else state end,finished=case when attempts+1>=5 then now() end where id=r.id;
   if r.attempts+1>=5 then failed:=failed+1; end if;
  end;
 end loop;
 delete from product_events where id=any(array(select id from product_events where at<now()-setting('retention_days')*interval '1 day' order by at limit 1000)); get diagnostics pruned=row_count;
 delete from journey_runs where id=any(array(select id from journey_runs where finished<now()-setting('retention_days')*interval '1 day' limit 1000));
 return jsonb_build_object('events',handled_n,'enrolled',enrolled,'moved',moved,'messages',sent,'failed',failed,'pruned',pruned);
end$$;

create or replace function mask_email(mail text) returns text language sql immutable set search_path=pg_catalog,pg_temp as $$select left(mail,1)||'***@'||split_part(mail,'@',2)$$;
create or replace function customers_page(q text,want_stage text,want_health text,page int) returns table(id int,name text,facts jsonb) language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('customers.read') then raise exception 'Access denied' using errcode='42501'; end if;
 return query select x.id,x.name,x.f from (select o.id,o.name,org_facts(o.id) f from organizations o where o.kind<>'platform' and position(lower(q) in lower(o.name||' '||o.city))>0) x
  where (want_stage='' or x.f->>'lifecycle'=want_stage) and (want_health='' or want_health=case when (x.f->>'health')::int>=setting('healthy_from') then 'healthy' when (x.f->>'health')::int<setting('risk_below') then 'risk' else 'watch' end)
  order by (x.f->>'health')::int,x.id limit 26 offset page*25;
end$$;
-- One customer. The view itself is written to the audit table in the same transaction.
create or replace function customer_view(who int) returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare f jsonb; tickets_found jsonb; begin
 if not staff_can('customers.read') then raise exception 'Access denied' using errcode='42501'; end if;
 f:=org_facts(who);
 if f is null then return null; end if;
 insert into events(actor,org,action,target) values(session_user_id(),tenant_id(),'customer_viewed',who);
 -- A role without the support permission gets null, so the page shows no ticket section.
 if to_regclass('growth.tickets') is not null and staff_can('support.read') then
  -- Column names belong to the support module, so only known plain fields are copied.
  select coalesce(jsonb_agg(x.t),'[]') into tickets_found from (select jsonb_strip_nulls(jsonb_build_object('id',t.j->'id','subject',t.j->'subject','status',coalesce(t.j->'status',t.j->'state'),'created',t.j->'created')) t
   from (select to_jsonb(k) j from tickets k) t where t.j->>'org'=who::text order by (t.j->>'id')::bigint desc limit 20) x;
 end if;
 return (select jsonb_build_object('id',o.id,'name',o.name,'created',o.created,'ends',o.ends,'facts',f,
  'members',(select coalesce(jsonb_agg(jsonb_build_object('role',m.role,'email',mask_email(m.email),'disabled',m.disabled) order by m.id),'[]') from members m where m.org=who),
  'timeline',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select name,at,source from product_events where org=who order by at desc,id desc limit 50) x),
  'campaigns',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select c.id,c.status,c.budget,c.spend,l.title from campaigns c join listings l on l.id=c.listing where c.org=who order by c.id desc limit 20) x),
  'tickets',tickets_found,
  'follow_ups',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select id,title,created,done from follow_ups where org=who order by done nulls first,id desc limit 20) x),
  'journeys',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select j.name,r.state,r.started,r.reason from journey_runs r join journeys j on j.id=r.journey where r.org=who order by r.id desc limit 20) x),
  'guidance',coalesce((select guidance from engage_preferences where org=who),true),
  'emails_shared',(select count(*) from leads where buyer=who and consent_at is not null)) from organizations o where o.id=who);
end$$;
create or replace function open_follow_ups() returns table(id int,org int,name text,title text,created timestamptz) language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('customers.read') then raise exception 'Access denied' using errcode='42501'; end if;
 return query select f.id,f.org,o.name,f.title,f.created from follow_ups f join organizations o on o.id=f.org where f.done is null order by f.id limit 100;
end$$;
create or replace function close_follow_up(which int) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not staff_can('customers.read') then raise exception 'Access denied' using errcode='42501'; end if;
 update follow_ups set done=now(),closer=session_user_id() where id=which and done is null; return found;
end$$;
create or replace function my_onboarding(skip boolean) returns jsonb language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
declare who int:=tenant_id(); me int:=session_user_id(); part text; begin
 select m.role into part from members m join organizations o on o.id=m.org where m.id=me and o.kind<>'platform';
 if part is null then raise exception 'Access denied' using errcode='42501'; end if;
 if skip then insert into onboarding_skips(member) values(me) on conflict do nothing; elsif not skip then delete from onboarding_skips where member=me; end if;
 return (select jsonb_build_object('steps',jsonb_agg(to_jsonb(s)),'percent',round(100.0*count(*) filter(where s.done)/count(*)),'skipped',exists(select from onboarding_skips where member=me)) from onboarding_steps(who,part) s);
end$$;
create or replace function my_guidance(wanted boolean) returns boolean language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if not exists(select from members m join organizations o on o.id=m.org where m.id=session_user_id() and o.kind<>'platform' and (wanted is null or m.role in ('owner','buyer'))) then raise exception 'Access denied' using errcode='42501'; end if;
 if wanted is not null then insert into engage_preferences(org,guidance,member) values(tenant_id(),wanted,session_user_id()) on conflict(org) do update set guidance=excluded.guidance,member=excluded.member,updated=now(); end if;
 return coalesce((select guidance from engage_preferences where org=tenant_id()),true);
end$$;

create or replace function engagement_metrics(period int) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,growth,pg_temp as $$
declare zone text:='Asia/Kolkata'; today date:=(now() at time zone 'Asia/Kolkata')::date; since timestamptz; week date; begin
 if not staff_can('analytics.read') then raise exception 'Access denied' using errcode='42501'; end if;
 if period is null or period not in (7,30,90) then raise exception 'Choose 7, 30 or 90 days' using errcode='22023'; end if;
 since:=(today-period+1)::timestamp at time zone zone; week:=date_trunc('week',today::timestamp)::date;
 return (with customer as (select * from organizations where kind<>'platform'),
 activity as materialized (
  select e.actor,e.org,(e.created at time zone zone)::date d from events e join customer c on c.id=e.org where e.actor is not null and e.action<>'denied' and e.created>now()-interval '70 days'
  union select e.actor,e.org,(e.at at time zone zone)::date from product_events e join customer c on c.id=e.org where e.actor is not null and e.at>now()-interval '70 days'),
 joined as (select c.id,c.status in ('verified','suspended') verified,case c.kind when 'supplier' then exists(select from listings l where l.org=c.id)
   else exists(select from leads d where d.buyer=c.id) or exists(select from requests r where r.buyer=c.id) end activated from customer c where c.created>=since),
 asked as (select distinct e.target id from events e where e.action='rfq_created' and e.created>=since),
 answered as (select d.id,extract(epoch from least((select min(m.created) from messages m where m.lead=d.id and m.sender=l.org),
   (select min(a.at) from deals x join deal_activity a on a.deal=x.id where x.lead=d.id and a.kind='stage'))-d.consent_at)/3600 hours
  from leads d join listings l on l.id=d.listing where d.consent_at>=since),
 cohort as (select id,date_trunc('week',created at time zone zone)::date w from customer where created>=(week-49)::timestamp at time zone zone)
 select jsonb_build_object('days',period,'today',today,
  'funnel',(select jsonb_build_object('registered',count(*),'verified',count(*) filter(where verified),'activated',count(*) filter(where verified and activated)) from joined),
  'active',(select jsonb_build_object('day',count(distinct actor) filter(where d=today),'week',count(distinct actor) filter(where d>today-7),'month',count(distinct actor) filter(where d>today-30)) from activity),
  'cohorts',(select coalesce(jsonb_agg(jsonb_build_object('week',w,'size',size,'kept',kept) order by w),'[]') from (
    select c.w,count(*) size,(select jsonb_agg((select count(distinct k.id) from cohort k join activity a on a.org=k.id where k.w=c.w and a.d>=c.w+n*7 and a.d<c.w+n*7+7) order by n) from generate_series(0,(week-c.w)/7) n) kept from cohort c group by c.w) x),
  'rfq',(select jsonb_build_object('requests',count(*),'quoted',count(*) filter(where exists(select from quotes q where q.request=a.id)),'ordered',count(*) filter(where exists(select from orders p where p.request=a.id))) from asked a),
  'response',(select jsonb_build_object('inquiries',count(*),'answered',count(hours),'median_hours',round((percentile_cont(0.5) within group(order by hours))::numeric,1)) from answered),
  'orders',(select jsonb_build_object('count',count(*),'value',coalesce(sum(q.total),0)) from orders p join quotes q on q.id=p.quote where p.created>=since),
  -- Annual terms count as one twelfth. A contract without a list price is counted but has no value here.
  'mrr',(select jsonb_build_object('subscriptions',count(*),'value',coalesce(sum(price),0),'unpriced',count(*) filter(where price is null)) from (
    select case when to_jsonb(c)->>'cycle'='annual' then round((to_jsonb(p)->>'annual')::numeric/12) else p.monthly end price
    from organizations c join plan_catalog p on p.code=plan_now(c.plan,c.ends,c.grace_until) where c.kind<>'platform' and p.code<>'Free' and not on_trial(c)) x),
  'churned',(select count(*) from organizations c where c.kind<>'platform' and not on_trial(c) and plan_now(c.plan,c.ends,c.grace_until)='Free' and (exists(select from product_events e where e.org=c.id and e.name='subscription_cancelled' and e.at>=since)
    or (c.plan<>'Free' and greatest(c.ends,c.grace_until) between since and now())))));
end$$;

-- Staff read these tables through row security. Every write goes through a checked function, except drafts.
do $$declare t text; begin
 foreach t in array array['engage_settings','engage_channels','product_events','engage_preferences','onboarding_skips','segments','segment_versions','journeys','journey_versions','journey_runs','journey_steps','journey_members','follow_ups'] loop
  execute format('alter table %I enable row level security',t);
  execute format('revoke all on %I from public',t);
  execute format('drop policy if exists engage_read on %I',t);
 end loop;
 foreach t in array array['engage_settings','engage_channels','segments','segment_versions','journeys','journey_versions','journey_runs','journey_steps'] loop
  execute format('create policy engage_read on %I for select to growth_runtime using(staff_can(''engage.read''))',t);
  execute format('grant select on %I to growth_runtime',t);
 end loop;
end$$;
drop policy if exists draft_add on journeys; create policy draft_add on journeys for insert to growth_runtime with check(staff_can('engage.write') and author=session_user_id());
drop policy if exists draft_edit on journeys; create policy draft_edit on journeys for update to growth_runtime using(staff_can('engage.write') and status<>'archived') with check(staff_can('engage.write'));
grant insert(name,graph,author),update(name,graph,revision,updated) on journeys to growth_runtime;
grant usage on sequence journeys_id_seq to growth_runtime;
create or replace function run_names(which int[]) returns table(id int,name text) language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select o.id,o.name from organizations o where staff_can('engage.read') and o.id=any(which)$$;
create or replace function graph_check(g jsonb) returns text[] language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select case when staff_can('engage.read') then graph_problems(g) end$$;
do $$declare f record; begin
 for f in select p.oid::regprocedure sign,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='growth' and p.proname=any(array[
  'setting','trusted_events','client_events','workspace_pages','record_event','feed_product_events','on_trial','feed_plan_events','track_use','onboarding_steps','org_facts','rule_fields','rule_problem','rule_match',
  'segment_orgs','segment_preview','save_segment','keep_version','graph_problems','change_journey','test_journey','enrol','advance_run','run_engagement','mask_email','customers_page','customer_view',
  'open_follow_ups','close_follow_up','my_onboarding','my_guidance','engagement_metrics','run_names','graph_check']) loop
  execute format('revoke all on function %s from public',f.sign);
  if f.proname=any(array['trusted_events','client_events','workspace_pages','track_use','rule_fields','segment_preview','save_segment','change_journey','test_journey','customers_page','customer_view',
   'open_follow_ups','close_follow_up','my_onboarding','my_guidance','engagement_metrics','run_names','graph_check']) then execute format('grant execute on function %s to growth_runtime',f.sign); end if;
 end loop;
end$$;
grant execute on function run_engagement(int) to growth_worker;

-- Ten starting points. They stay drafts until a person publishes them, and an existing row is never changed.
insert into journeys(template,name,graph) values
('welcome','Welcome','{"trigger":{"type":"event","event":"business_verified","once":true},"start":"hello","nodes":[
 {"id":"hello","type":"message","title":"Your business is verified","body":"Welcome. Open the dashboard to see what you can do next.","page":"Dashboard","next":"end"},{"id":"end","type":"exit"}]}'),
('incomplete_onboarding','Incomplete onboarding','{"trigger":{"type":"event","event":"business_verified","once":true},"exit":{"field":"onboarding","op":"more_than","value":99},"start":"wait","nodes":[
 {"id":"wait","type":"delay","hours":72,"next":"remind"},
 {"id":"remind","type":"message","title":"Finish your setup","body":"A few setup steps are still open. They help other businesses find and trust you.","page":"Dashboard","next":"end"},{"id":"end","type":"exit"}]}'),
('first_listing','First listing','{"trigger":{"type":"event","event":"storefront_published","once":true},"exit":{"field":"listings","op":"more_than","value":0},"start":"wait","nodes":[
 {"id":"wait","type":"delay","hours":24,"next":"remind"},
 {"id":"remind","type":"message","title":"Publish your first listing","body":"Your storefront is live but has no listing. Buyers can contact you after you add one.","page":"Storefront","next":"end"},{"id":"end","type":"exit"}]}'),
('first_inquiry','First inquiry','{"trigger":{"type":"event","event":"inquiry_received","once":true},"start":"tell","nodes":[
 {"id":"tell","type":"message","title":"You have your first inquiry","body":"Reply with a clear price and delivery time. Buyers often compare several suppliers.","page":"Leads","next":"end"},{"id":"end","type":"exit"}]}'),
('unanswered_inquiry','Unanswered inquiry','{"trigger":{"type":"event","event":"inquiry_received"},"exit":{"field":"unanswered","op":"is","value":0},"start":"wait","nodes":[
 {"id":"wait","type":"delay","hours":24,"next":"remind"},
 {"id":"remind","type":"message","title":"An inquiry waits for your reply","body":"A buyer contacted you and has no reply yet.","page":"Leads","next":"longer"},
 {"id":"longer","type":"delay","hours":48,"next":"follow"},{"id":"follow","type":"task","title":"Ask the supplier why inquiries stay unanswered","next":"end"},{"id":"end","type":"exit"}]}'),
('trial_conversion','Trial conversion','{"trigger":{"type":"daily","hour":10,"once":true,"rule":{"all":[{"field":"billing","op":"is","value":"trial"},{"field":"trial_days_left","op":"less_than","value":4}]}},"start":"tell","nodes":[
 {"id":"tell","type":"message","title":"Your trial ends soon","body":"Choose a plan in Membership to keep all your listings live.","page":"Membership","next":"end"},{"id":"end","type":"exit"}]}'),
('failed_payment','Failed payment','{"trigger":{"type":"event","event":"payment_failed"},"exit":{"field":"billing","op":"is_not","value":"grace"},"start":"tell","nodes":[
 {"id":"tell","type":"message","title":"Your payment did not go through","body":"Your plan stays active for a short time. Open Membership to try the payment again.","page":"Membership","next":"wait"},
 {"id":"wait","type":"delay","hours":48,"next":"follow"},{"id":"follow","type":"task","title":"Contact the owner about the failed payment","next":"end"},{"id":"end","type":"exit"}]}'),
('inactive_customer','Inactive customer','{"trigger":{"type":"daily","hour":10,"wait_days":60,"rule":{"field":"days_since_activity","op":"more_than","value":14}},"exit":{"field":"days_since_activity","op":"less_than","value":3},"start":"tell","nodes":[
 {"id":"tell","type":"message","title":"See what is new in the marketplace","body":"You have not used your workspace for two weeks. New requests and suppliers may fit your business.","page":"Discover","next":"wait"},
 {"id":"wait","type":"delay","hours":336,"next":"follow"},{"id":"follow","type":"task","title":"Check why this customer stopped using the workspace","next":"end"},{"id":"end","type":"exit"}]}'),
('plan_limit','Plan limit reached','{"trigger":{"type":"event","event":"listing_published","wait_days":30},"start":"full","nodes":[
 {"id":"full","type":"condition","rule":{"all":[{"field":"listing_room","op":"is","value":0},{"any":[{"field":"plan","op":"is","value":"Free"},{"field":"plan","op":"is","value":"Starter"},{"field":"plan","op":"is","value":"Pro"}]}]},"yes":"tell","no":"end"},
 {"id":"tell","type":"message","title":"You use all listings in your plan","body":"Compare plans in Membership if you want to publish more listings.","page":"Membership","next":"end"},{"id":"end","type":"exit"}]}'),
('cancellation','Cancellation','{"trigger":{"type":"event","event":"subscription_cancelled","wait_days":30},"start":"tell","nodes":[
 {"id":"tell","type":"message","title":"Your subscription was cancelled","body":"Your account stays open on the Free plan. Listings above the Free limit are hidden, not deleted.","page":"Membership","next":"follow"},
 {"id":"follow","type":"task","title":"Ask the owner why they cancelled","next":"end"},{"id":"end","type":"exit"}]}')
on conflict(template) do nothing;
commit;
