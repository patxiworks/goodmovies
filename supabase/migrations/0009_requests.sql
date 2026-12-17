-- GoodMovies · per-user "request list": movies a member wants to request.
-- Members manage their own list (approval required to add/edit); admins can
-- read everyone's lists. Idempotent.

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  requester_name text,             -- denormalised so admins see who asked
  movie_id bigint not null,        -- the sheet's ID
  movie_title text,
  note text,                       -- optional
  created_at timestamptz not null default now(),
  unique (user_id, movie_id)
);
alter table public.requests enable row level security;

drop policy if exists "requests: read own or admin" on public.requests;
drop policy if exists "requests: insert own"        on public.requests;
drop policy if exists "requests: update own"        on public.requests;
drop policy if exists "requests: delete own"        on public.requests;

create policy "requests: read own or admin" on public.requests
  for select using (auth.uid() = user_id or public.is_admin());
create policy "requests: insert own" on public.requests
  for insert with check (auth.uid() = user_id and public.is_approved());
create policy "requests: update own" on public.requests
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.is_approved());
create policy "requests: delete own" on public.requests
  for delete using (auth.uid() = user_id);
