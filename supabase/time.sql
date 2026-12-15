-- Run AFTER setup.sql. A fact is true from starts_at until ends_at (null = still true).
create table if not exists facts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  domain text not null check (domain in ('body','soul','spirit')),
  facet text not null check (facet in ('where','doing','with','credentials','ideology')),
  value text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  prec text not null default 'minute'
    check (prec in ('minute','hour','day','week','month','quarter','year')),
  entry_id uuid,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists facts_user_time on facts (user_id, starts_at);
create index if not exists facts_user_updated on facts (user_id, updated_at);
alter table facts enable row level security;
drop policy if exists "own facts" on facts;
create policy "own facts" on facts for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
notify pgrst, 'reload schema';
