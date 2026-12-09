create table entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null default '',
  lang text not null default 'en',
  kind text not null default 'note',
  ai jsonb not null default '[]',
  audio_path text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on entries (user_id, updated_at);
alter table entries enable row level security;
create policy "own entries" on entries for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table entry_versions (
  id bigserial primary key,
  entry_id uuid, user_id uuid, body text,
  saved_at timestamptz default now()
);
alter table entry_versions enable row level security;
create policy "own versions" on entry_versions for select using (auth.uid() = user_id);

create function log_version() returns trigger language plpgsql security definer as $$
begin
  if old.body is distinct from new.body and old.body <> '' then
    insert into entry_versions(entry_id, user_id, body) values (old.id, old.user_id, old.body);
  end if;
  return new;
end $$;
create trigger t_version before update on entries for each row execute function log_version();

insert into storage.buckets (id, name, public) values ('audio', 'audio', false) on conflict do nothing;
create policy "own audio" on storage.objects for all
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
