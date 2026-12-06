-- Similarity dedupe with blocking by city + category + day to avoid a full self-join.
create or replace function ysf.dedupe_similar(p_days integer default 7, p_threshold numeric default 0.92)
returns integer
language plpgsql
security definer
set search_path = ysf, public, extensions
as $$
declare
  updated_count integer;
begin
  set local statement_timeout = '120s';

  with base as (
    select
      id,
      raw_text,
      coalesce(city, '') as city_key,
      coalesce(category_id, 0) as category_key,
      date_trunc('day', created_at) as day_key,
      created_at
    from ysf.leads
    where duplicate_of is null
      and created_at > now() - make_interval(days => greatest(p_days, 1))
  ),
  blocks as (
    select city_key, category_key, day_key
    from base
    group by city_key, category_key, day_key
    having count(*) between 2 and 80
  ),
  pairs as (
    select
      a.id as newer_id,
      b.id as older_id,
      similarity(a.raw_text, b.raw_text) as score
    from base a
    join blocks ba
      on ba.city_key = a.city_key
     and ba.category_key = a.category_key
     and ba.day_key = a.day_key
    join base b
      on b.city_key = a.city_key
     and b.category_key = a.category_key
     and b.day_key = a.day_key
     and b.id <> a.id
     and b.created_at < a.created_at
     and a.raw_text % b.raw_text
    where similarity(a.raw_text, b.raw_text) >= p_threshold
    limit 5000
  ),
  best as (
    select distinct on (newer_id) newer_id, older_id, score
    from pairs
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

revoke all on function ysf.dedupe_similar(integer, numeric) from public, anon, authenticated;
grant execute on function ysf.dedupe_similar(integer, numeric) to service_role;
