-- GoodMovies · let admins remove reported movies from the review queue. Idempotent.

drop policy if exists "reports: admin delete" on public.reports;
create policy "reports: admin delete" on public.reports
  for delete using (public.is_admin());
