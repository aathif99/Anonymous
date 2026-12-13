begin;
create table public.admin_sessions (
 digest text primary key,
 admin_id uuid not null,
 expires_at timestamptz not null
);
create table public.request_limits (
 bucket text primary key,
 hits integer not null,
 expires_at timestamptz not null
);
create index limits_expiry on public.request_limits(expires_at);
alter table public.admin_sessions enable row level security;
alter table public.request_limits enable row level security;
revoke all on public.admin_sessions,public.request_limits from public,anon,authenticated;
grant select,insert,delete on public.admin_sessions to service_role;
grant select,insert,update,delete on public.request_limits to service_role;

create function public.record_attempt(p_bucket text,p_seconds integer)
returns integer language plpgsql set search_path='' as $$
declare total integer;
begin
 delete from public.request_limits where expires_at<=now();
 delete from public.admin_sessions where expires_at<=now();
 insert into public.request_limits as r values(p_bucket,1,now()+make_interval(secs=>p_seconds))
 on conflict(bucket) do update set hits=r.hits+1
 returning hits into total;
 return total;
end $$;
revoke execute on function public.record_attempt(text,integer) from public,anon,authenticated;
grant execute on function public.record_attempt(text,integer) to service_role;
commit;
