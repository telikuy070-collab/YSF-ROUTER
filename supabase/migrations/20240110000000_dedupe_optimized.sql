-- Optimized near-duplicate pass: avoid a correlated phone subquery per pair.
create or replace function ysf.dedupe_leads(p_days integer default 7)
returns integer
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
declare
  updated_count integer;
begin
  set local statement_timeout = '120s';

  with exact_pairs as (
    select a.id as newer_id, b.id as older_id, 1.0::numeric as score
    from ysf.leads a
    join ysf.leads b
      on a.id <> b.id
     and b.duplicate_of is null
     and a.created_at > b.created_at
     and a.raw_text = b.raw_text
     and (a.city is null or b.city is null or lower(a.city) = lower(b.city))
    where a.created_at > now() - make_interval(days => greatest(p_days, 1))
      and a.duplicate_of is null
  ),
  similar_pairs as (
    select a.id as newer_id, b.id as older_id, similarity(a.raw_text, b.raw_text)::numeric as score
    from ysf.leads a
    join ysf.leads b
      on a.id <> b.id
     and b.duplicate_of is null
     and a.created_at > b.created_at
     and a.raw_text % b.raw_text
     and similarity(a.raw_text, b.raw_text) >= 0.90
     and (a.city is null or b.city is null or lower(a.city) = lower(b.city))
    where a.created_at > now() - make_interval(days => greatest(p_days, 1))
      and a.duplicate_of is null
  ),
  phone_pairs as (
    select a.id as newer_id, b.id as older_id, 0.95::numeric as score
    from ysf.lead_contacts ca
    join ysf.lead_contacts cb
      on cb.normalized_value = ca.normalized_value
     and cb.kind = 'phone'
     and cb.lead_id <> ca.lead_id
    join ysf.leads a on a.id = ca.lead_id
    join ysf.leads b on b.id = cb.lead_id
    where ca.kind = 'phone'
      and ca.normalized_value is not null
      and b.duplicate_of is null
      and a.created_at > b.created_at
      and a.created_at > now() - make_interval(days => greatest(p_days, 1))
      and a.duplicate_of is null
  ),
  all_pairs as (
    select * from exact_pairs
    union all
    select * from similar_pairs
    union all
    select * from phone_pairs
  ),
  best as (
    select distinct on (newer_id) newer_id, older_id, score
    from all_pairs
    order by newer_id, score desc
  )
  update ysf.leads l
  set duplicate_of = best.older_id,
      duplicate_score = best.score,
      status = 'archived',
      updated_at = now()
  from best
  where l.id = best.newer_id
    and l.duplicate_of is null;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function ysf.dedupe_leads(integer) from public, anon, authenticated;
grant execute on function ysf.dedupe_leads(integer) to service_role;
