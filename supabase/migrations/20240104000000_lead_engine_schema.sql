-- Step 1: raw/leads separation, golden-set labels, and parser metrics.
-- Legacy `listings`/`contacts` remain for the current UI and are backfilled once.

create table if not exists ysf.raw_items (
  id bigserial primary key,
  source text not null,
  source_id text not null,
  url text,
  fetched_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb,
  content_hash text,
  created_at timestamptz not null default now(),
  unique (source, source_id)
);

create index if not exists raw_items_url_idx on ysf.raw_items (url);
create index if not exists raw_items_fetched_idx on ysf.raw_items (fetched_at desc);

create table if not exists ysf.leads (
  id uuid primary key default gen_random_uuid(),
  raw_item_id bigint references ysf.raw_items(id) on delete set null,
  legacy_listing_id uuid references ysf.listings(id) on delete set null,
  source text not null,
  source_id text not null,
  url text,
  intent text not null default 'unknown'
    check (intent in ('demand', 'supply', 'spam', 'ambiguous', 'unknown')),
  intent_confidence numeric(4, 3) not null default 0
    check (intent_confidence >= 0 and intent_confidence <= 1),
  category_id integer references ysf.categories(id) on delete set null,
  service text,
  raw_text text not null,
  city text,
  district text,
  region_id integer references ysf.regions(id) on delete set null,
  geom geography(Point, 4326),
  price numeric,
  currency text,
  urgency text not null default 'unknown'
    check (urgency in ('low', 'normal', 'high', 'unknown')),
  published_at timestamptz,
  time_source text,
  status text not null default 'new'
    check (status in ('new', 'needs_review', 'qualified', 'archived')),
  score numeric(6, 3) not null default 0,
  classifier_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id),
  unique (legacy_listing_id)
);

create index if not exists leads_intent_status_idx on ysf.leads (intent, status, published_at desc);
create index if not exists leads_category_idx on ysf.leads (category_id);
create index if not exists leads_geom_idx on ysf.leads using gist (geom);
create index if not exists leads_city_idx on ysf.leads (city);

create table if not exists ysf.lead_contacts (
  id bigserial primary key,
  lead_id uuid not null references ysf.leads(id) on delete cascade,
  kind text not null check (kind in ('phone', 'telegram', 'whatsapp', 'email')),
  value text not null,
  normalized_value text,
  confidence numeric(4, 3) not null default 1 check (confidence >= 0 and confidence <= 1),
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  unique (lead_id, kind, value)
);

create index if not exists lead_contacts_lead_idx on ysf.lead_contacts (lead_id);
create index if not exists lead_contacts_value_idx on ysf.lead_contacts (value);

create table if not exists ysf.lead_labels (
  id bigserial primary key,
  lead_id uuid not null references ysf.leads(id) on delete cascade,
  labeler text not null,
  intent_gold text not null check (intent_gold in ('demand', 'supply', 'spam', 'ambiguous')),
  category_gold integer references ysf.categories(id) on delete set null,
  phone_gold boolean,
  location_gold boolean,
  duplicate_of uuid references ysf.leads(id) on delete set null,
  notes text,
  labeled_at timestamptz not null default now(),
  unique (lead_id, labeler)
);

create table if not exists ysf.crawl_runs (
  id bigserial primary key,
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'error')),
  fetched integer not null default 0,
  inserted integer not null default 0,
  duplicates integer not null default 0,
  errors integer not null default 0,
  meta jsonb not null default '{}'::jsonb
);

create index if not exists crawl_runs_source_idx on ysf.crawl_runs (source, started_at desc);

alter table ysf.raw_items enable row level security;
alter table ysf.leads enable row level security;
alter table ysf.lead_contacts enable row level security;
alter table ysf.lead_labels enable row level security;
alter table ysf.crawl_runs enable row level security;

drop policy if exists "authenticated_read_leads" on ysf.leads;
create policy "authenticated_read_leads" on ysf.leads
  for select to authenticated using (true);

drop policy if exists "authenticated_read_lead_contacts" on ysf.lead_contacts;
create policy "authenticated_read_lead_contacts" on ysf.lead_contacts
  for select to authenticated using (true);

revoke all on ysf.raw_items, ysf.lead_labels, ysf.crawl_runs from anon, authenticated;
grant select on ysf.leads, ysf.lead_contacts to authenticated;
grant all on ysf.raw_items, ysf.leads, ysf.lead_contacts, ysf.lead_labels, ysf.crawl_runs to service_role;
grant usage, select on all sequences in schema ysf to service_role;

-- Backfill one raw item per legacy listing. Lalafo's source id lives in raw.id.
insert into ysf.raw_items (source, source_id, url, fetched_at, payload, content_hash)
select
  l.source,
  coalesce(l.raw ->> 'id', l.url),
  l.url,
  l.created_at,
  coalesce(l.raw, jsonb_build_object('legacy_url', l.url)),
  l.content_hash
from ysf.listings l
where coalesce(l.raw ->> 'id', l.url) is not null
on conflict (source, source_id) do nothing;

-- Backfill legacy listings into the new canonical lead table.
insert into ysf.leads (
  raw_item_id, legacy_listing_id, source, source_id, url, intent, intent_confidence,
  category_id, raw_text, city, district, region_id, geom, published_at, time_source,
  status, classifier_version, created_at, updated_at
)
select
  r.id,
  l.id,
  l.source,
  coalesce(l.raw ->> 'id', l.url),
  l.url,
  case when l.type = 'demand' then 'demand' else 'supply' end,
  0.500,
  l.category_id,
  l.raw_text,
  l.city,
  l.district,
  l.region_id,
  l.geom,
  l.published_at,
  l.time_source,
  case when l.status = 'active' then 'new' else 'archived' end,
  'legacy-listings',
  l.created_at,
  l.updated_at
from ysf.listings l
join ysf.raw_items r
  on r.source = l.source
 and r.source_id = coalesce(l.raw ->> 'id', l.url)
on conflict do nothing;

insert into ysf.lead_contacts (lead_id, kind, value, normalized_value, verified)
select l.id, c.kind, c.value, c.value, c.verified
from ysf.contacts c
join ysf.leads l on l.legacy_listing_id = c.listing_id
on conflict (lead_id, kind, value) do nothing;

create or replace view ysf.lead_eval as
select
  l.id,
  l.source,
  l.intent,
  l.intent_confidence,
  l.category_id,
  l.raw_text,
  l.city,
  l.district,
  (l.geom is not null) as has_location,
  exists (
    select 1 from ysf.lead_contacts c
    where c.lead_id = l.id and c.kind = 'phone'
  ) as has_phone,
  b.intent_gold,
  b.category_gold,
  b.phone_gold,
  b.location_gold,
  b.duplicate_of,
  b.labeler,
  b.labeled_at
from ysf.leads l
left join lateral (
  select *
  from ysf.lead_labels
  where lead_id = l.id
  order by labeled_at desc
  limit 1
) b on true;

create or replace function ysf.parser_metrics()
returns jsonb
language sql
stable
security invoker
set search_path = ysf, public
as $$
with counts as (
  select
    count(*)::int as total_leads,
    count(*) filter (where intent = 'demand')::int as demand_leads,
    count(*) filter (where intent = 'supply')::int as supply_leads,
    count(*) filter (where status = 'needs_review')::int as review_leads,
    count(*) filter (
      where exists (select 1 from ysf.lead_contacts c where c.lead_id = l.id and c.kind = 'phone')
    )::int as with_phone,
    count(*) filter (where geom is not null)::int as with_location
  from ysf.leads l
),
labeled as (
  select *
  from ysf.lead_eval
  where intent_gold is not null
),
quality as (
  select
    count(*)::int as labeled,
    count(*) filter (where intent = intent_gold)::int as correct,
    count(*) filter (where intent_gold = 'demand')::int as gold_demand,
    count(*) filter (where intent_gold = 'demand' and intent = 'demand')::int as true_positive,
    count(*) filter (where intent_gold is not null and intent = 'demand')::int as labeled_predicted_demand
  from labeled
)
select jsonb_build_object(
  'total_leads', c.total_leads,
  'demand_leads', c.demand_leads,
  'supply_leads', c.supply_leads,
  'needs_review', c.review_leads,
  'phone_coverage', case when c.total_leads = 0 then null else round(c.with_phone::numeric / c.total_leads, 4) end,
  'location_coverage', case when c.total_leads = 0 then null else round(c.with_location::numeric / c.total_leads, 4) end,
  'labeled', q.labeled,
  'label_accuracy', case when q.labeled = 0 then null else round(q.correct::numeric / q.labeled, 4) end,
  'demand_recall', case when q.gold_demand = 0 then null else round(q.true_positive::numeric / q.gold_demand, 4) end,
  'demand_precision', case when q.labeled_predicted_demand = 0 then null else round(q.true_positive::numeric / q.labeled_predicted_demand, 4) end
)
from counts c cross join quality q;
$$;

revoke all on ysf.lead_eval from public, anon, authenticated;
grant select on ysf.lead_eval to service_role;
revoke all on function ysf.parser_metrics() from public, anon, authenticated;
grant execute on function ysf.parser_metrics() to service_role;
