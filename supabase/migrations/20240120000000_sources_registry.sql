-- Source registry: configuration and health for each demand source adapter.
create table if not exists ysf.sources (
  key text primary key,
  name text not null,
  kind text not null check (kind in ('telegram', 'web', 'api')),
  enabled boolean not null default false,
  status text not null default 'disabled' check (status in ('active', 'paused', 'error', 'disabled')),
  last_run_at timestamptz,
  last_error text,
  token_bucket numeric not null default 10,
  last_call timestamptz,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sources_enabled_idx on ysf.sources (enabled, status);

alter table ysf.sources enable row level security;

drop policy if exists "authenticated_read_sources" on ysf.sources;
create policy "authenticated_read_sources" on ysf.sources
  for select to authenticated using (true);

drop policy if exists "authenticated_update_sources" on ysf.sources;
create policy "authenticated_update_sources" on ysf.sources
  for update to authenticated using (true) with check (true);

grant select, update on ysf.sources to authenticated;
grant all on ysf.sources to service_role;

-- Seed initial sources (Telegram is pre-configured; others disabled by default)
insert into ysf.sources (key, name, kind, enabled, status, config) values
  ('telegram', 'Telegram Userbot', 'telegram', true, 'active', '{"chats_table": "telegram_chats"}'::jsonb),
  ('kwork', 'Kwork', 'web', false, 'disabled', '{"base_url": "https://kwork.ru", "project_path": "/projects"}'::jsonb),
  ('flru', 'FL.ru', 'web', false, 'disabled', '{"base_url": "https://www.fl.ru", "project_path": "/projects"}'::jsonb),
  ('habr_freelance', 'Habr Freelance', 'web', false, 'disabled', '{"base_url": "https://freelance.habr.com", "project_path": "/tasks"}'::jsonb),
  ('weblancer', 'Weblancer', 'web', false, 'disabled', '{"base_url": "https://www.weblancer.net", "project_path": "/jobs"}'::jsonb),
  ('freelancehunt', 'Freelancehunt', 'web', false, 'disabled', '{"base_url": "https://freelancehunt.com", "project_path": "/project"}'::jsonb),
  ('hhru', 'hh.ru API', 'api', false, 'disabled', '{"base_url": "https://api.hh.ru", "vacancies_path": "/vacancies"}'::jsonb)
on conflict (key) do nothing;

-- Extend crawl_runs with source_key for linking to sources registry
alter table ysf.crawl_runs
  add column if not exists source_key text references ysf.sources(key);

create index if not exists crawl_runs_source_key_idx on ysf.crawl_runs (source_key, started_at desc);