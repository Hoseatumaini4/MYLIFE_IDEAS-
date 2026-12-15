-- Run AFTER setup.sql and time.sql. Plans, payments and USSD access.
create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text unique,
  plan text not null default 'free',
  plan_expires timestamptz
);
alter table profiles enable row level security;
drop policy if exists "read own profile" on profiles;
create policy "read own profile" on profiles for select using (auth.uid() = user_id);
-- No insert/update policy: only the server (service role) can change plans.

create table if not exists payments (
  reference text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null, amount integer not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
alter table payments enable row level security;
drop policy if exists "read own payments" on payments;
create policy "read own payments" on payments for select using (auth.uid() = user_id);

create table if not exists ussd_pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null, fails int not null default 0, locked_until timestamptz
);
alter table ussd_pins enable row level security; -- no policies: server only
notify pgrst, 'reload schema';
