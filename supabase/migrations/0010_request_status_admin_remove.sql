-- GoodMovies · request status (requested | fulfilled) set by admins, and
-- admin removal of requests and proposals. Idempotent.

alter table public.requests
  add column if not exists status text not null default 'requested';  -- requested | fulfilled

-- Admins can change status on (and remove) anyone's requests.
drop policy if exists "requests: admin update" on public.requests;
drop policy if exists "requests: admin delete" on public.requests;
create policy "requests: admin update" on public.requests
  for update using (public.is_admin()) with check (public.is_admin());
create policy "requests: admin delete" on public.requests
  for delete using (public.is_admin());

-- Members may edit their own request (its note) but not its status: keep the
-- old status unless the change comes from an admin.
create or replace function public.guard_request_status()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and not public.is_admin() then
    new.status := old.status;
  end if;
  return new;
end;
$$;

drop trigger if exists request_status_guard on public.requests;
create trigger request_status_guard
  before update on public.requests
  for each row execute function public.guard_request_status();

-- Admins can remove proposed films.
drop policy if exists "proposals: admin delete" on public.proposals;
create policy "proposals: admin delete" on public.proposals
  for delete using (public.is_admin());
