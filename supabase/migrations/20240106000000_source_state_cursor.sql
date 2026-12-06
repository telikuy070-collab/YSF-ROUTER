-- Incremental parser state.
alter table ysf.source_state
  add column if not exists last_run_at timestamptz,
  add column if not exists cursor text,
  add column if not exists last_error text,
  add column if not exists updated_at timestamptz not null default now();
