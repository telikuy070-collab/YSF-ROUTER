-- The owner cabinet shows source health from crawl_runs.
grant select on ysf.crawl_runs to authenticated;

drop policy if exists "authenticated_read_crawl_runs" on ysf.crawl_runs;
create policy "authenticated_read_crawl_runs" on ysf.crawl_runs
  for select to authenticated using (true);
