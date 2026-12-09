insert into ysf.sources (key, name, kind, enabled, status, config)
values (
  'freelance_ru',
  'Freelance.ru',
  'web',
  false,
  'disabled',
  '{"local":true,"base_url":"https://freelance.ru","list_path":"/task","sitemap":"https://freelance.ru/sitemap/tasks-1.xml","max_pages":1}'::jsonb
)
on conflict (key) do update
set name = excluded.name,
    kind = excluded.kind,
    config = coalesce(ysf.sources.config, '{}'::jsonb) || excluded.config,
    updated_at = now();

update ysf.sources
set config = coalesce(config, '{}'::jsonb) || '{"local":true,"base_url":"https://www.weblancer.net","project_path":"/freelance"}'::jsonb,
    updated_at = now()
where key = 'weblancer';
