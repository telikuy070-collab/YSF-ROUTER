-- Incremental cursor per source query (a global cursor is wrong for a query matrix).
create table if not exists ysf.source_cursors (
  source text not null,
  query text not null default '',
  cursor timestamptz,
  last_run_at timestamptz,
  last_error text,
  primary key (source, query)
);

alter table ysf.source_cursors enable row level security;
revoke all on ysf.source_cursors from public, anon, authenticated;
grant all on ysf.source_cursors to service_role;
