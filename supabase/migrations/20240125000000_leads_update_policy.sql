drop policy if exists authenticated_update_leads on ysf.leads;
create policy authenticated_update_leads on ysf.leads
  for update to authenticated
  using (true)
  with check (true);
