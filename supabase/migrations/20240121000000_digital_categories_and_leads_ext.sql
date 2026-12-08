-- Digital services taxonomy (extends categories with digital-specific tree)
create table if not exists ysf.digital_categories (
  id bigserial primary key,
  parent_id bigint references ysf.digital_categories(id),
  name text not null,
  slug text not null unique,
  path text not null,
  description text,
  icon text,
  sort_order integer default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists digital_categories_path_trgm_idx on ysf.digital_categories using gin (path extensions.gin_trgm_ops);
create index if not exists digital_categories_parent_idx on ysf.digital_categories (parent_id);

alter table ysf.digital_categories enable row level security;

drop policy if exists "authenticated_read_digital_categories" on ysf.digital_categories;
create policy "authenticated_read_digital_categories" on ysf.digital_categories
  for select to authenticated using (true);

grant select on ysf.digital_categories to authenticated;
grant all on ysf.digital_categories to service_role;
grant usage, select on sequence ysf.digital_categories_id_seq to authenticated, service_role;

-- Seed digital categories tree (CIS-focused digital services)
insert into ysf.digital_categories (name, slug, path, description, icon, sort_order) values
  -- Level 1
  ('Веб-разработка', 'web-dev', 'web-dev', 'Сайты, веб-приложения, лендинги, админки', 'briefcase', 1),
  ('Боты и Telegram', 'bots-telegram', 'bots-telegram', 'Telegram-боты, веб-аппы, мини-аппы', 'message', 2),
  ('ИИ и Автоматизация', 'ai-automation', 'ai-automation', 'LLM-интеграции, RAG, агенты, no-code автоматизация', 'database', 3),
  ('CRM и Интеграции', 'crm-integrations', 'crm-integrations', 'Bitrix24, AmoCRM, вебхуки, API-связки', 'database', 4),
  ('Дизайн и UX', 'design-ux', 'design-ux', 'UI/UX, прототипы, дизайн-системы, иллюстрации', 'briefcase', 5),
  ('Маркетинг и Производительность', 'marketing-performance', 'marketing-performance', 'Таргет, контекст, SMM, email-маркетинг, CRO', 'briefcase', 6),
  ('SEO', 'seo', 'seo', 'Технический SEO, контент, ссылки, аудит', 'briefcase', 7),
  ('Контент и Видео', 'content-video', 'content-video', 'Копирайтинг, рерайт, монтаж, моушн, Reels/Shorts', 'briefcase', 8),
  ('Аналитика и Данные', 'analytics-data', 'analytics-data', 'GA4, GTM, дашборды, BI, парсинг, DWH', 'briefcase', 9),
  ('No-code / Low-code', 'nocode-lowcode', 'nocode-lowcode', 'Bubble, FlutterFlow, Make, n8n, Airtable, Softr', 'briefcase', 10),
  ('DevOps и QA', 'devops-qa', 'devops-qa', 'CI/CD, контейнеры, инфраструктура, автотесты, нагрузочное', 'briefcase', 11),
  ('Поддержка и Операции', 'support-ops', 'support-ops', 'Helpdesk, техподдержка, модерация, операционные задачи', 'briefcase', 12)
on conflict (slug) do nothing;

-- Subcategories
insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Сайты-визитки и лендинги', 'landing-pages', 'web-dev.landing-pages', 'Простые сайты на конструкторах или коде', 'briefcase', 1
from ysf.digital_categories where slug = 'web-dev'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Полноценные веб-приложения', 'web-apps', 'web-dev.web-apps', 'SaaS, маркетплейсы, личные кабинеты', 'briefcase', 2
from ysf.digital_categories where slug = 'web-dev'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Админки и дашборды', 'admin-dashboards', 'web-dev.admin-dashboards', 'Внутренние инструменты, панели управления', 'briefcase', 3
from ysf.digital_categories where slug = 'web-dev'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'E-commerce и каталоги', 'ecommerce', 'web-dev.ecommerce', 'Интернет-магазины, каталоги товаров', 'briefcase', 4
from ysf.digital_categories where slug = 'web-dev'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Telegram-боты (на кодe)', 'telegram-bots-code', 'bots-telegram.telegram-bots-code', 'Python/Node/Go боты с БД и логикой', 'message', 1
from ysf.digital_categories where slug = 'bots-telegram'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Telegram Mini Apps', 'telegram-mini-apps', 'bots-telegram.telegram-mini-apps', 'Веб-аппы внутри Telegram', 'message', 2
from ysf.digital_categories where slug = 'bots-telegram'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Боты на конструкторах', 'telegram-bots-nocode', 'bots-telegram.telegram-bots-nocode', 'Manybot, BotHelp, Salebot и др.', 'message', 3
from ysf.digital_categories where slug = 'bots-telegram'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'LLM-интеграции и RAG', 'llm-rag', 'ai-automation.llm-rag', 'Встраивание LLM, векторный поиск, контекст', 'database', 1
from ysf.digital_categories where slug = 'ai-automation'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'AI-агенты и цепочки', 'ai-agents', 'ai-automation.ai-agents', 'Автономные агенты, инструменты, планирование', 'database', 2
from ysf.digital_categories where slug = 'ai-automation'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'No-code автоматизация (n8n, Make)', 'nocode-automation', 'ai-automation.nocode-automation', 'Воркфлоу без кода, интеграции', 'database', 3
from ysf.digital_categories where slug = 'ai-automation'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Bitrix24', 'bitrix24', 'crm-integrations.bitrix24', 'Настройка, кастомизация, REST API', 'database', 1
from ysf.digital_categories where slug = 'crm-integrations'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'AmoCRM / Kommo', 'amocrm', 'crm-integrations.amocrm', 'Воронки, виджеты, API, вебхуки', 'database', 2
from ysf.digital_categories where slug = 'crm-integrations'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Прочие CRM и ERP', 'other-crm', 'crm-integrations.other-crm', 'Salesforce, HubSpot, 1С, кастомные', 'database', 3
from ysf.digital_categories where slug = 'crm-integrations'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'API-связки и вебхуки', 'api-webhooks', 'crm-integrations.api-webhooks', 'Интеграция сервисов, мидлвари', 'database', 4
from ysf.digital_categories where slug = 'crm-integrations'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'UI/UX дизайн', 'ui-ux', 'design-ux.ui-ux', 'Исследования, прототипы, юзабилити', 'briefcase', 1
from ysf.digital_categories where slug = 'design-ux'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Дизайн-системы и UI-kit', 'design-systems', 'design-ux.design-systems', 'Компоненты, токены, документация', 'briefcase', 2
from ysf.digital_categories where slug = 'design-ux'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Иллюстрации и 3D', 'illustrations-3d', 'design-ux.illustrations-3d', 'Кастомная графика, иконки, 3D-ассеты', 'briefcase', 3
from ysf.digital_categories where slug = 'design-ux'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Таргетированная реклама', 'targeted-ads', 'marketing-performance.targeted-ads', 'ВК, myTarget, Яндекс, ТГ-реклама', 'briefcase', 1
from ysf.digital_categories where slug = 'marketing-performance'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Контекстная реклама', 'context-ads', 'marketing-performance.context-ads', 'Яндекс.Директ, РСЯ, поиск', 'briefcase', 2
from ysf.digital_categories where slug = 'marketing-performance'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'SMM и контент-маркетинг', 'smm-content', 'marketing-performance.smm-content', 'Стратегия, календарь, комьюнити', 'briefcase', 3
from ysf.digital_categories where slug = 'marketing-performance'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Email-маркетинг и пуш', 'email-push', 'marketing-performance.email-push', 'Рассылки, цепочки, автоматизация', 'briefcase', 4
from ysf.digital_categories where slug = 'marketing-performance'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'CRO и A/B тесты', 'cro-ab', 'marketing-performance.cro-ab', 'Оптимизация конверсии, эксперименты', 'briefcase', 5
from ysf.digital_categories where slug = 'marketing-performance'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Технический SEO', 'technical-seo', 'seo.technical-seo', 'Индексация, скорость, структура, схемы', 'briefcase', 1
from ysf.digital_categories where slug = 'seo'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Контентный SEO', 'content-seo', 'seo.content-seo', 'Кластеризация, статьи, E-E-A-T', 'briefcase', 2
from ysf.digital_categories where slug = 'seo'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Ссылочное ранжирование', 'link-building', 'seo.link-building', 'Аутрич, крауд, PBN, анализ профиля', 'briefcase', 3
from ysf.digital_categories where slug = 'seo'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Копирайтинг и рерайт', 'copywriting', 'content-video.copywriting', 'Статьи, лендинги, кейсы, письма', 'briefcase', 1
from ysf.digital_categories where slug = 'content-video'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Видеомонтаж и моушн', 'video-motion', 'content-video.video-motion', 'Reels, Shorts, YouTube, анимация', 'briefcase', 2
from ysf.digital_categories where slug = 'content-video'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Подкасты и аудио', 'podcasts-audio', 'content-video.podcasts-audio', 'Запись, монтаж, оформление', 'briefcase', 3
from ysf.digital_categories where slug = 'content-video'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'GA4 и GTM', 'ga4-gtm', 'analytics-data.ga4-gtm', 'Настройка событий, ecommerce, консент', 'briefcase', 1
from ysf.digital_categories where slug = 'analytics-data'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Дашборды и BI', 'dashboards-bi', 'analytics-data.dashboards-bi', 'Metabase, Superset, Power BI, Looker', 'briefcase', 2
from ysf.digital_categories where slug = 'analytics-data'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Парсинг и сбор данных', 'parsing-data', 'analytics-data.parsing-data', 'Скрапинг, ETL, очистка данных', 'briefcase', 3
from ysf.digital_categories where slug = 'analytics-data'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Bubble', 'bubble', 'nocode-lowcode.bubble', 'Полноценные приложения на Bubble', 'briefcase', 1
from ysf.digital_categories where slug = 'nocode-lowcode'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'FlutterFlow', 'flutterflow', 'nocode-lowcode.flutterflow', 'Мобильные и веб-приложения', 'briefcase', 2
from ysf.digital_categories where slug = 'nocode-lowcode'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Make / n8n', 'make-n8n', 'nocode-lowcode.make-n8n', 'Автоматизация процессов', 'briefcase', 3
from ysf.digital_categories where slug = 'nocode-lowcode'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Airtable / Softr / Glide', 'airtable-softr', 'nocode-lowcode.airtable-softr', 'Базы данных и порталы', 'briefcase', 4
from ysf.digital_categories where slug = 'nocode-lowcode'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'CI/CD и контейнеры', 'cicd-containers', 'devops-qa.cicd-containers', 'GitHub Actions, GitLab, Docker, K8s', 'briefcase', 1
from ysf.digital_categories where slug = 'devops-qa'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Инфраструктура и облака', 'infra-cloud', 'devops-qa.infra-cloud', 'AWS, Yandex Cloud, Selectel, Terraform', 'briefcase', 2
from ysf.digital_categories where slug = 'devops-qa'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Автотесты и QA', 'autotests-qa', 'devops-qa.autotests-qa', 'Playwright, Cypress, k6, нагрузочное', 'briefcase', 3
from ysf.digital_categories where slug = 'devops-qa'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Helpdesk и техподдержка', 'helpdesk-support', 'support-ops.helpdesk-support', 'Zendesk, Intercom, кастомные', 'briefcase', 1
from ysf.digital_categories where slug = 'support-ops'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Модерация контента', 'content-moderation', 'support-ops.content-moderation', 'Текст, фото, видео, комментарии', 'briefcase', 2
from ysf.digital_categories where slug = 'support-ops'
on conflict (slug) do nothing;

insert into ysf.digital_categories (parent_id, name, slug, path, description, icon, sort_order)
select id, 'Операционные задачи', 'ops-tasks', 'support-ops.ops-tasks', 'Ввод данных, проверки, рутины', 'briefcase', 3
from ysf.digital_categories where slug = 'support-ops'
on conflict (slug) do nothing;

-- Classifier state on raw items
alter table ysf.raw_items
  add column if not exists processed_at timestamptz;

create index if not exists raw_items_processed_idx on ysf.raw_items (processed_at);

-- Extend leads with digital demand fields
alter table ysf.leads
  add column if not exists digital_category_id bigint references ysf.digital_categories(id) on delete set null,
  add column if not exists country text,
  add column if not exists language text,
  add column if not exists currency text,
  add column if not exists budget_min numeric,
  add column if not exists budget_max numeric,
  add column if not exists budget_text text,
  add column if not exists is_remote boolean not null default true,
  add column if not exists skills text[],
  add column if not exists source_kind text,
  add column if not exists summary text,
  add column if not exists ai_confidence numeric(4,3),
  add column if not exists ai_reason text;

create index if not exists leads_digital_category_idx on ysf.leads (digital_category_id);
create index if not exists leads_country_idx on ysf.leads (country);
create index if not exists leads_language_idx on ysf.leads (language);
create index if not exists leads_budget_idx on ysf.leads (budget_min, budget_max);
create index if not exists leads_skills_gin_idx on ysf.leads using gin (skills);
create index if not exists leads_source_kind_idx on ysf.leads (source_kind);