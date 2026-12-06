-- Lead enrichment fields used by the hybrid classifier and scoring.
alter table ysf.leads
  add column if not exists category_confidence numeric(4, 3) not null default 0,
  add column if not exists geo_confidence numeric(4, 3) not null default 0,
  add column if not exists score_breakdown jsonb not null default '{}'::jsonb;

create index if not exists leads_score_idx on ysf.leads (score desc, published_at desc);
