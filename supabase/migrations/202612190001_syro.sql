create table public.catalog (
 id text primary key check(length(id) between 1 and 150),
 upload_id text,
 digest text unique not null check(digest ~ '^[a-f0-9]{64}$'),
 bytes bigint not null check(bytes between 1 and 9000000000),
 metadata jsonb not null check(octet_length(metadata::text)<400000),
 ready boolean default false not null,
 published boolean default false not null check(not published or ready)
);
create table public.library (
 account uuid default auth.uid() references auth.users on delete cascade,
 kind text check(kind in ('playlist','history','stats','preferences','profile')),
 id text check(length(id)<=180),
 value jsonb not null check(octet_length(value::text)<250000),
 primary key(account,kind,id)
);
alter table public.catalog enable row level security;
alter table public.library enable row level security;
revoke all on public.catalog, public.library from anon, authenticated;
grant select (id,metadata,published) on public.catalog to authenticated;
grant select,insert,update,delete on public.library to authenticated;
grant all on public.catalog to service_role;
create policy playback on public.catalog for select to authenticated using(published);
create policy personal on public.library for all to authenticated
 using(account=auth.uid()) with check(account=auth.uid());

create function public.budget() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('bytes',coalesce(sum(bytes+200000),0),'database',pg_database_size(current_database()),
 'users',(select count(*) from auth.users)) from public.catalog
$$;
revoke execute on function public.budget() from public,anon,authenticated;
grant execute on function public.budget() to service_role;

create function public.reserve_media(track text, hash text, size_bytes bigint, tags jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(784122);
 if exists(select from public.catalog where digest=hash and id=track and bytes=size_bytes and not ready) then return; end if;
 if (select coalesce(sum(bytes+200000),0) from public.catalog)+size_bytes+200000>9000000000
 or pg_database_size(current_database())>450000000 then raise exception 'Storage limit'; end if;
 insert into public.catalog(id,digest,bytes,metadata) values(track,hash,size_bytes,tags);
end $$;
revoke execute on function public.reserve_media(text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_media(text,text,bigint,jsonb) to service_role;

create function public.check_library_budget() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if pg_database_size(current_database())>450000000 then raise exception 'Database capacity reached'; end if;
 if tg_op='INSERT' and (select count(*) from public.library where account=new.account)>=20000
 and not exists(select from public.library where account=new.account and kind=new.kind and id=new.id)
 then raise exception 'Account record limit reached'; end if;
 return new;
end $$;
create trigger enforce_library_budget before insert or update on public.library
 for each row execute function public.check_library_budget();

create table public.requests(bucket text primary key, n int not null);
alter table public.requests enable row level security;
revoke all on public.requests from anon,authenticated;
create function public.admit(uid uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare hits int;
begin
 insert into public.requests values(uid::text||':'||floor(extract(epoch from now())/60),1)
 on conflict(bucket) do update set n=public.requests.n+1 returning n into hits;
 if hits>90 then return false; end if;
 insert into public.requests values(to_char(now(),'YYYY-MM'),1)
 on conflict(bucket) do update set n=public.requests.n+1 returning n into hits;
 return hits<=150000;
end $$;
revoke execute on function public.admit(uuid) from public,anon,authenticated;
grant execute on function public.admit(uuid) to service_role;
