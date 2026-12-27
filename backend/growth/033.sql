begin;
set local search_path=growth;
-- Private files. The row decides who can read a file. The bytes live in the store that the row names.
create table if not exists files(
 id uuid primary key default gen_random_uuid(), org int not null references organizations, member int not null references members,
 purpose text not null check(purpose in ('message','verification')), name text not null check(length(name) between 1 and 120),
 mime text not null check(mime in ('application/pdf','image/png','image/jpeg','image/webp')), size int not null check(size between 1 and 1048576),
 store text not null check(store in ('database','supabase')), message int references messages, created timestamptz not null default now(),
 check(purpose='message' or message is null));
create index if not exists files_message on files(message) where message is not null;
create index if not exists files_org on files(org,created);
create table if not exists file_data(file uuid primary key references files on delete cascade, data bytea not null check(octet_length(data) between 1 and 1048576));
create or replace function speaks_for_business() returns boolean language sql stable security definer set search_path=pg_catalog,growth,pg_temp as
 $$select exists(select from members m join organizations o on o.id=m.org where m.id=session_user_id() and not m.disabled and m.role in ('owner','buyer') and o.kind<>'platform')$$;
revoke all on function speaks_for_business() from public;
grant execute on function speaks_for_business() to growth_runtime;
alter table files enable row level security;
alter table file_data enable row level security;
revoke all on files,file_data from public;
grant select,insert(id,org,member,purpose,name,mime,size,store),update(message),delete on files to growth_runtime;
grant select,insert on file_data to growth_runtime;
drop policy if exists file_read on files;
create policy file_read on files for select to growth_runtime using(case purpose
 when 'message' then (message is null and member=session_user_id()) or exists(select from messages m where m.id=message)
 else (org=tenant_id() and speaks_for_business()) or staff_can('businesses.verify') end);
drop policy if exists file_add on files;
create policy file_add on files for insert to growth_runtime with check(org=tenant_id() and member=session_user_id() and message is null and
 case purpose when 'message' then actor_role() in ('owner','sales','buyer') else speaks_for_business() end);
-- A file joins one message of its own sender, once.
drop policy if exists file_send on files;
create policy file_send on files for update to growth_runtime using(purpose='message' and message is null and member=session_user_id())
 with check(exists(select from messages m where m.id=message and m.sender=files.org and m.sender=tenant_id()));
drop policy if exists file_drop on files;
create policy file_drop on files for delete to growth_runtime using(org=tenant_id() and message is null and (member=session_user_id() or purpose='message'));
drop policy if exists data_read on file_data;
create policy data_read on file_data for select to growth_runtime using(exists(select from files f where f.id=file));
drop policy if exists data_add on file_data;
create policy data_add on file_data for insert to growth_runtime with check(exists(select from files f where f.id=file and f.org=tenant_id() and f.member=session_user_id() and f.message is null));
create or replace function guard_file() returns trigger language plpgsql security definer set search_path=pg_catalog,growth,pg_temp as $$
begin
 if tg_op='INSERT' then
  perform pg_advisory_xact_lock(741743,new.org);
  if (select count(*) from files where org=new.org and created>now()-interval '1 hour')>=60 then raise exception 'Too many files. Try again in one hour.' using errcode='23514'; end if;
  if new.purpose='verification' and (select count(*) from files where org=new.org and purpose='verification')>=5 then raise exception 'Keep up to 5 verification documents. Remove one first.' using errcode='23514'; end if;
 else
  perform 1 from messages where id=new.message for update;
  if (select count(*) from files where message=new.message)>=3 then raise exception 'Attach up to 3 files' using errcode='23514'; end if;
 end if;
 return new;
end$$;
revoke all on function guard_file() from public;
drop trigger if exists guard_file on files; create trigger guard_file before insert or update of message on files for each row execute function guard_file();
commit;
