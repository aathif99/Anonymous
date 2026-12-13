create table public.messages (
 id uuid primary key default gen_random_uuid(),
 content text not null check(length(content) between 1 and 32000 and content ~ '[^[:space:]]' and cardinality(regexp_split_to_array(trim(content), '[[:space:]]+')) <= 1000),
 is_read boolean not null default false,
 is_favourite boolean not null default false,
 is_archived boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 read_at timestamptz
);
create index messages_received on public.messages(created_at desc,id);
create index messages_unread on public.messages(created_at desc) where not is_read;
create table public.settings (
 id boolean primary key default true check(id),
 enabled boolean not null default true,
 blocked text not null default '',
 reports integer not null default 0
);
insert into public.settings default values;
create function public.message_times() returns trigger language plpgsql set search_path='' as $$
begin
 new.created_at=old.created_at;
 new.updated_at=clock_timestamp();
 new.read_at=case when new.is_read then coalesce(old.read_at,new.updated_at) end;
 return new;
end $$;
create trigger message_times before update on public.messages for each row execute function public.message_times();
alter table public.messages enable row level security;
alter table public.settings enable row level security;
revoke all on public.messages,public.settings from public,anon,authenticated;
grant select,insert,update,delete on public.messages,public.settings to service_role;
create policy private_messages on public.messages as restrictive for all to anon,authenticated using(false) with check(false);
create policy private_settings on public.settings as restrictive for all to anon,authenticated using(false) with check(false);
create function public.remove_abuse(target uuid) returns void language plpgsql set search_path='' as $$
begin
 delete from public.messages where id=target;
 if found then update public.settings set reports=reports+1 where id; end if;
end $$;
revoke execute on function public.remove_abuse(uuid) from public,anon,authenticated;
grant execute on function public.remove_abuse(uuid) to service_role;

alter table public.settings add column revision bigint not null default 0;
create function public.signal_insert() returns trigger language plpgsql set search_path='' as $$
begin
 update public.settings set revision=revision+1 where id and enabled;
 if not found then raise exception 'paused'; end if;
 return new;
end $$;
create trigger signal_insert before insert on public.messages for each row execute function public.signal_insert();
alter publication supabase_realtime add table public.settings;
