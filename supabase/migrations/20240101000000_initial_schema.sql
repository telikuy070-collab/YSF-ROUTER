-- Enable required extensions
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Create ysf schema
create schema if not exists ysf;

-- Set search path for convenience
set search_path = ysf, public, extensions;

-- Categories table
create table ysf.categories (
  id bigserial primary key,
  parent_id bigint references ysf.categories(id),
  name text not null,
  slug text not null unique,
  path text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index categories_path_trgm_idx on ysf.categories using gin (path extensions.gin_trgm_ops);
create index categories_parent_idx on ysf.categories (parent_id);

-- Regions table
create table ysf.regions (
  id bigserial primary key,
  parent_id bigint references ysf.regions(id),
  name text not null,
  type text not null check (type in ('region', 'city', 'district')),
  geom geography(point, 4326),
  path text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index regions_geom_gist_idx on ysf.regions using gist (geom);
create index regions_path_trgm_idx on ysf.regions using gin (path extensions.gin_trgm_ops);
create index regions_parent_idx on ysf.regions (parent_id);
create index regions_type_idx on ysf.regions (type);

-- Listings table
create table ysf.listings (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('demand', 'supply')),
  source text not null,
  url text not null unique,
  content_hash text not null,
  raw_text text not null,
  category_id bigint references ysf.categories(id),
  category_vec vector(1536),
  region_id bigint references ysf.regions(id),
  city text,
  district text,
  geom geography(point, 4326),
  is_nearby boolean default false,
  is_remote boolean default false,
  published_at timestamptz,
  time_source text check (time_source in ('parsed', 'imported')),
  geocode_attempts integer not null default 0,
  geocode_last_attempt_at timestamptz,
  status text not null default 'active' check (status in ('active', 'closed', 'expired')),
  version integer default 1,
  raw jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index listings_type_status_published_idx on ysf.listings (type, status, published_at desc nulls last);
create index listings_geom_gist_idx on ysf.listings using gist (geom);
create index listings_raw_text_trgm_idx on ysf.listings using gin (raw_text extensions.gin_trgm_ops);
create index listings_category_vec_ivfflat_idx on ysf.listings using ivfflat (category_vec vector_cosine_ops) with (lists = 100);
create index listings_category_id_idx on ysf.listings (category_id);
create index listings_region_id_idx on ysf.listings (region_id);
create index listings_source_idx on ysf.listings (source);
create index listings_content_hash_idx on ysf.listings (content_hash);

-- Contacts table (not accessible via anon/auth)
create table ysf.contacts (
  id bigserial primary key,
  listing_id uuid not null references ysf.listings(id) on delete cascade,
  kind text not null check (kind in ('phone', 'telegram', 'whatsapp', 'email')),
  value text not null,
  verified boolean default false,
  created_at timestamptz default now(),
  unique (listing_id, kind, value)
);

create index contacts_listing_idx on ysf.contacts (listing_id);

-- Deals table
create table ysf.deals (
  id uuid primary key default gen_random_uuid(),
  demand_id uuid not null references ysf.listings(id) on delete cascade,
  supply_id uuid references ysf.listings(id) on delete set null,
  match_score numeric,
  status text not null default 'proposed' check (status in ('proposed', 'confirmed', 'closed')),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (demand_id, supply_id)
);

create unique index deals_demand_only_idx on ysf.deals (demand_id) where supply_id is null;
create index deals_owner_idx on ysf.deals (owner_id);
create index deals_demand_idx on ysf.deals (demand_id);
create index deals_supply_idx on ysf.deals (supply_id);

-- Push subscriptions table
create table ysf.push_subscriptions (
  endpoint text primary key,
  keys jsonb not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz default now()
);

create index push_subscriptions_user_idx on ysf.push_subscriptions (user_id);

-- Fetch queue table
create table ysf.fetch_queue (
  id bigserial primary key,
  source text not null,
  url text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'dead')),
  attempts integer default 0,
  next_run_at timestamptz default now(),
  priority integer default 5,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (source, url)
);

create index fetch_queue_status_next_run_idx on ysf.fetch_queue (status, next_run_at);
create index fetch_queue_source_idx on ysf.fetch_queue (source);

-- Fetch log table
create table ysf.fetch_log (
  id bigserial primary key,
  source text not null,
  url text,
  level text not null check (level in ('info', 'warn', 'error')),
  message text not null,
  created_at timestamptz default now()
);

create index fetch_log_source_created_idx on ysf.fetch_log (source, created_at desc);
create index fetch_log_level_idx on ysf.fetch_log (level);

-- Source state table
create table ysf.source_state (
  source text primary key,
  token_bucket numeric default 10,
  last_call timestamptz default now()
);

-- App settings table (for Telegram bot token, etc.)
create table ysf.app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz default now()
);

-- Push send log table (for deduplication)
create table ysf.push_send_log (
  id bigserial primary key,
  demand_id uuid not null references ysf.listings(id) on delete cascade,
  endpoint text not null,
  sent_at timestamptz default now(),
  unique (demand_id, endpoint)
);

create index push_send_log_demand_idx on ysf.push_send_log (demand_id);

-- Enable RLS on all tables
alter table ysf.categories enable row level security;
alter table ysf.regions enable row level security;
alter table ysf.listings enable row level security;
alter table ysf.contacts enable row level security;
alter table ysf.deals enable row level security;
alter table ysf.push_subscriptions enable row level security;
alter table ysf.fetch_queue enable row level security;
alter table ysf.fetch_log enable row level security;
alter table ysf.source_state enable row level security;
alter table ysf.app_settings enable row level security;
alter table ysf.push_send_log enable row level security;

-- Revoke all permissions from anon and authenticated
revoke all on schema ysf from anon, authenticated;
revoke all on all tables in schema ysf from anon, authenticated;
revoke all on all sequences in schema ysf from anon, authenticated;
revoke all on all functions in schema ysf from anon, authenticated;

-- Schema usage is required in addition to table grants
grant usage on schema ysf to anon, authenticated, service_role;

-- Grant SELECT on categories/regions/listings to anon and authenticated
grant select on ysf.categories to anon, authenticated;
grant select on ysf.regions to anon, authenticated;
grant select on ysf.listings to anon, authenticated;

-- Grant owner-scoped privileges on deals and push_subscriptions to authenticated
grant select, insert, update, delete on ysf.deals to authenticated;
grant select, insert, update, delete on ysf.push_subscriptions to authenticated;

-- Grant full access to service_role
grant all on schema ysf to service_role;
grant all on all tables in schema ysf to service_role;
grant all on all sequences in schema ysf to service_role;
grant all on all functions in schema ysf to service_role;

-- RLS Policies

-- Categories: anon+auth SELECT
create policy "categories_select_anon_auth" on ysf.categories
  for select to anon, authenticated using (true);

-- Regions: anon+auth SELECT
create policy "regions_select_anon_auth" on ysf.regions
  for select to anon, authenticated using (true);

-- Listings: anon+auth SELECT only active; service_role all
create policy "listings_select_anon_auth" on ysf.listings
  for select to anon, authenticated using (status = 'active');

-- Contacts: NO anon/auth policies (service role only via EF)

-- Deals: authenticated owner_id=auth.uid() ALL
create policy "deals_all_owner" on ysf.deals
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Push subscriptions: authenticated user_id=auth.uid() ALL
create policy "push_subs_all_owner" on ysf.push_subscriptions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Fetch queue/log/state/settings: RLS enabled, no anon/auth policies (service only)

-- Expose ysf schema to PostgREST
alter role authenticator set pgrst.db_schemas = 'public, storage, graphql_public, ysf';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

-- Seed categories
insert into ysf.categories (name, slug, path) values
  ('Недвижимость', 'real-estate', 'real-estate'),
  ('Транспорт', 'transport', 'transport'),
  ('Работа', 'jobs', 'jobs'),
  ('Услуги', 'services', 'services'),
  ('Товары', 'goods', 'goods'),
  ('Сельхоз', 'agriculture', 'agriculture'),
  ('Строительство', 'construction', 'construction'),
  ('Образование', 'education', 'education'),
  ('Медицина', 'medicine', 'medicine'),
  ('Прочее', 'other', 'other')
on conflict (slug) do nothing;

-- Seed regions (Kyrgyzstan regions + major cities)
insert into ysf.regions (name, type, path) values
  ('Бишкек', 'city', 'bishkek'),
  ('Ош', 'city', 'osh'),
  ('Чуйская область', 'region', 'chuy-region'),
  ('Иссык-Кульская область', 'region', 'issyk-kul-region'),
  ('Нарынская область', 'region', 'naryn-region'),
  ('Таласская область', 'region', 'talas-region'),
  ('Баткенская область', 'region', 'batken-region'),
  ('Джалал-Абадская область', 'region', 'jalal-abad-region'),
  ('Ошская область', 'region', 'osh-region')
on conflict do nothing;

-- Add districts for major cities
insert into ysf.regions (name, type, parent_id, path)
select 'Ленинский', 'district', id, 'bishkek-leninsky' from ysf.regions where name = 'Бишкек' and type = 'city'
on conflict do nothing;
insert into ysf.regions (name, type, parent_id, path)
select 'Октябрьский', 'district', id, 'bishkek-oktyabrsky' from ysf.regions where name = 'Бишкек' and type = 'city'
on conflict do nothing;
insert into ysf.regions (name, type, parent_id, path)
select 'Первомайский', 'district', id, 'bishkek-pervomaisky' from ysf.regions where name = 'Бишкек' and type = 'city'
on conflict do nothing;
insert into ysf.regions (name, type, parent_id, path)
select 'Свердловский', 'district', id, 'bishkek-sverdlovsky' from ysf.regions where name = 'Бишкек' and type = 'city'
on conflict do nothing;

insert into ysf.regions (name, type, parent_id, path)
select 'Центральный', 'district', id, 'osh-central' from ysf.regions where name = 'Ош' and type = 'city'
on conflict do nothing;

-- RPC functions for atomic fetch queue operations
create or replace function ysf.claim_fetch_tasks(p_batch_size int, p_max_concurrent int)
returns setof ysf.fetch_queue
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
declare
  task_record ysf.fetch_queue;
begin
  for task_record in
    update ysf.fetch_queue
    set status = 'running',
        attempts = attempts + 1,
        updated_at = now()
    where id in (
      select id from ysf.fetch_queue
      where status = 'pending'
        and next_run_at <= now()
      order by priority desc, next_run_at asc
      limit p_batch_size
      for update skip locked
    )
    returning *
  loop
    return next task_record;
  end loop;
  return;
end;
$$;

create or replace function ysf.complete_fetch_task(p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
begin
  update ysf.fetch_queue
  set status = 'done',
      next_run_at = now(),
      updated_at = now()
  where id = p_task_id;
end;
$$;

create or replace function ysf.fail_fetch_task(p_task_id bigint, p_next_run timestamptz, p_error text)
returns void
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
declare
  task ysf.fetch_queue;
begin
  select * into task from ysf.fetch_queue where id = p_task_id;
  if task.attempts >= 4 then
    update ysf.fetch_queue
    set status = 'dead',
        updated_at = now()
    where id = p_task_id;
  else
    update ysf.fetch_queue
    set status = 'pending',
        next_run_at = p_next_run,
        updated_at = now()
    where id = p_task_id;
  end if;
  
  insert into ysf.fetch_log (source, url, level, message)
  values (
    (select source from ysf.fetch_queue where id = p_task_id),
    (select url from ysf.fetch_queue where id = p_task_id),
    'error',
    p_error
  );
end;
$$;

-- RPC for geocoding with failure tracking
create or replace function ysf.mark_geocode_failed(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
begin
  update ysf.listings
  set geocode_attempts = geocode_attempts + 1,
      geocode_last_attempt_at = now(),
      updated_at = now()
  where id = p_listing_id;
end;
$$;

-- RPC for reveal contacts rate limiting
create or replace function ysf.check_reveal_rate_limit(p_user_id uuid, p_max_per_minute int default 10)
returns boolean
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
declare
  reveal_count int;
begin
  select count(*) into reveal_count
  from ysf.fetch_log
  where source = 'reveal_contact'
    and url = p_user_id::text
    and created_at >= now() - interval '1 minute';
  
  return reveal_count < p_max_per_minute;
end;
$$;

-- RPC for logging reveal contact
create or replace function ysf.log_reveal_contact(p_user_id uuid, p_listing_id uuid, p_count int)
returns void
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
begin
  insert into ysf.fetch_log (source, url, level, message)
  values ('reveal_contact', p_user_id::text, 'info', format('Revealed %s contacts for %s', p_count, p_listing_id));
end;
$$;

-- RPC for nearby search
create or replace function ysf.listings_nearby(
  p_lng double precision,
  p_lat double precision,
  p_radius_km double precision,
  p_type text default 'demand',
  p_limit int default 20
)
returns setof ysf.listings
language sql
security definer
set search_path = ysf, public, extensions
as $$
  select *
  from ysf.listings
  where type = p_type
    and status = 'active'
    and geom is not null
    and st_dwithin(geom, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_radius_km * 1000)
  order by published_at desc nulls last
  limit p_limit;
$$;

-- RPC for categorize using trigram similarity
create or replace function ysf.categorize_listing(p_listing_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
declare
  l_raw_text text;
  matched_id bigint;
begin
  select raw_text into l_raw_text from ysf.listings where id = p_listing_id;
  if not found then return false; end if;

  select c.id into matched_id
  from ysf.categories c
  where similarity(l_raw_text, c.name) > 0.3
  order by similarity(l_raw_text, c.name) desc
  limit 1;

  if matched_id is not null then
    update ysf.listings set category_id = matched_id, updated_at = now() where id = p_listing_id;
    return true;
  end if;

  return false;
end;
$$;

-- Function privileges: service role only, except the public read RPC.
revoke all on all functions in schema ysf from public, anon, authenticated;
grant execute on all functions in schema ysf to service_role;
grant execute on function ysf.listings_nearby(double precision, double precision, double precision, text, int) to anon, authenticated;