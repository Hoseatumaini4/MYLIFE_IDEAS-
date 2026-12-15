create table if not exists entries (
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
alter table entries add column if not exists kind text not null default 'note';
alter table entries add column if not exists audio_path text;
alter table entries add column if not exists info jsonb;
alter table entries add column if not exists loc jsonb;
alter table entries add column if not exists answers jsonb not null default '[]';
alter table entries add column if not exists asked jsonb not null default '[]';
alter table entries add column if not exists round int not null default 0;
alter table entries add column if not exists qdone boolean not null default false;
alter table entries add column if not exists unit text;
alter table entries add column if not exists pkey text;
create index if not exists entries_user_updated on entries (user_id, updated_at);
alter table entries enable row level security;
drop policy if exists "own entries" on entries;
create policy "own entries" on entries for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists entry_versions (
  id bigserial primary key,
  entry_id uuid, user_id uuid, body text,
  saved_at timestamptz default now()
);
alter table entry_versions enable row level security;
drop policy if exists "own versions" on entry_versions;
create policy "own versions" on entry_versions for select using (auth.uid() = user_id);

create or replace function log_version() returns trigger language plpgsql security definer as $$
begin
  if old.body is distinct from new.body and old.body <> '' then
    insert into entry_versions(entry_id, user_id, body) values (old.id, old.user_id, old.body);
  end if;
  return new;
end $$;
drop trigger if exists t_version on entries;
create trigger t_version before update on entries for each row execute function log_version();

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on entries to authenticated;
grant select on entry_versions to authenticated;

notify pgrst, 'reload schema';
