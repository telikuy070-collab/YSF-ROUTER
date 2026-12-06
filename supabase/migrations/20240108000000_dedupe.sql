-- Source categories for the raw layer and near-duplicate detection.
alter table ysf.leads
  add column if not exists source_category_id text,
  add column if not exists source_category_name text,
  add column if not exists duplicate_of uuid references ysf.leads(id) on delete set null,
  add column if not exists duplicate_score numeric(4, 3);

create index if not exists leads_raw_text_trgm_idx on ysf.leads using gin (raw_text gin_trgm_ops);
create index if not exists leads_duplicate_of_idx on ysf.leads (duplicate_of);

create or replace function ysf.dedupe_leads(p_days integer default 7)
returns integer
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
declare
  updated_count integer;
begin
  with pairs as (
    select
      a.id as newer_id,
      b.id as older_id,
      similarity(a.raw_text, b.raw_text) as score,
      row_number() over (
        partition by a.id
        order by b.created_at asc, b.id asc
      ) as rn
    from ysf.leads a
    join ysf.leads b
      on a.id <> b.id
     and b.duplicate_of is null
     and a.created_at > b.created_at
     and (a.raw_text = b.raw_text or similarity(a.raw_text, b.raw_text) >= 0.90 or exists (
       select 1
       from ysf.lead_contacts ca
       join ysf.lead_contacts cb
         on cb.normalized_value = ca.normalized_value
        and cb.kind = 'phone'
       where ca.lead_id = a.id
         and cb.lead_id = b.id
         and ca.kind = 'phone'
         and ca.normalized_value is not null
     ))
     and (a.city is null or b.city is null or lower(a.city) = lower(b.city))
    where a.created_at > now() - make_interval(days => greatest(p_days, 1))
      and a.duplicate_of is null
  )
  update ysf.leads l
  set duplicate_of = p.older_id,
      duplicate_score = p.score,
      status = 'archived',
      updated_at = now()
  from pairs p
  where p.rn = 1
    and l.id = p.newer_id
    and l.duplicate_of is null;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function ysf.dedupe_leads(integer) from public, anon, authenticated;
grant execute on function ysf.dedupe_leads(integer) to service_role;
