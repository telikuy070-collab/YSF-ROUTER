-- Extended parser metrics: duplicate rate and contact/location label accuracy.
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
    count(*) filter (where intent = 'demand')::int as labeled_predicted_demand,
    count(*) filter (where phone_gold is not null)::int as phone_labeled,
    count(*) filter (where phone_gold is not null and has_phone = phone_gold)::int as phone_correct,
    count(*) filter (where location_gold is not null)::int as location_labeled,
    count(*) filter (where location_gold is not null and has_location = location_gold)::int as location_correct
  from labeled
),
duplicates as (
  select count(*)::int as duplicate_items
  from ysf.raw_items r
  where r.content_hash is not null
    and exists (
      select 1 from ysf.raw_items r2
      where r2.content_hash = r.content_hash and r2.id <> r.id
    )
)
select jsonb_build_object(
  'total_leads', c.total_leads,
  'demand_leads', c.demand_leads,
  'supply_leads', c.supply_leads,
  'needs_review', c.review_leads,
  'phone_coverage', case when c.total_leads = 0 then null else round(c.with_phone::numeric / c.total_leads, 4) end,
  'location_coverage', case when c.total_leads = 0 then null else round(c.with_location::numeric / c.total_leads, 4) end,
  'duplicate_rate', case when c.total_leads = 0 then null else round(d.duplicate_items::numeric / c.total_leads, 4) end,
  'labeled', q.labeled,
  'label_accuracy', case when q.labeled = 0 then null else round(q.correct::numeric / q.labeled, 4) end,
  'demand_recall', case when q.gold_demand = 0 then null else round(q.true_positive::numeric / q.gold_demand, 4) end,
  'demand_precision', case when q.labeled_predicted_demand = 0 then null else round(q.true_positive::numeric / q.labeled_predicted_demand, 4) end,
  'phone_accuracy', case when q.phone_labeled = 0 then null else round(q.phone_correct::numeric / q.phone_labeled, 4) end,
  'location_accuracy', case when q.location_labeled = 0 then null else round(q.location_correct::numeric / q.location_labeled, 4) end
)
from counts c cross join quality q cross join duplicates d;
$$;

revoke all on function ysf.parser_metrics() from public, anon, authenticated;
grant execute on function ysf.parser_metrics() to service_role;
