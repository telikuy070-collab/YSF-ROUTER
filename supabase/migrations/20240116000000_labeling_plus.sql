-- Labeling workflow: confidence filter, category labels, notes.
drop function if exists ysf.label_queue(integer);
drop function if exists ysf.save_lead_label(uuid, text);

create or replace function ysf.label_queue(
  p_limit integer default 100,
  p_low_confidence boolean default false
)
returns table (
  id uuid,
  raw_text text,
  intent text,
  intent_confidence numeric,
  category_id integer,
  category_name text,
  source_category_id text,
  city text,
  source text,
  has_phone boolean,
  has_location boolean
)
language sql
stable
security definer
set search_path = ysf, public
as $$
  select
    l.id,
    l.raw_text,
    l.intent,
    l.intent_confidence,
    l.category_id,
    c.name as category_name,
    l.source_category_id,
    l.city,
    l.source,
    exists (select 1 from ysf.lead_contacts lc where lc.lead_id = l.id and lc.kind = 'phone') as has_phone,
    (l.geom is not null) as has_location
  from ysf.leads l
  left join ysf.categories c on c.id = l.category_id
  where l.duplicate_of is null
    and not exists (
      select 1 from ysf.lead_labels b
      where b.lead_id = l.id and b.labeler = 'owner'
    )
    and (
      not p_low_confidence
      or l.intent_confidence < 0.8
      or l.intent = 'ambiguous'
    )
  order by
    case when p_low_confidence then l.intent_confidence end asc nulls last,
    l.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

create or replace function ysf.save_lead_label(
  p_lead_id uuid,
  p_intent text,
  p_category_id integer default null,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ysf, public
as $$
begin
  if p_intent not in ('demand', 'supply', 'spam', 'ambiguous') then
    raise exception 'invalid intent: %', p_intent using errcode = '22023';
  end if;
  insert into ysf.lead_labels (lead_id, labeler, intent_gold, category_gold, notes, labeled_at)
  values (p_lead_id, 'owner', p_intent, p_category_id, p_notes, now())
  on conflict (lead_id, labeler)
  do update set
    intent_gold = excluded.intent_gold,
    category_gold = excluded.category_gold,
    notes = excluded.notes,
    labeled_at = now();
end;
$$;

revoke all on function ysf.label_queue(integer, boolean) from public, anon, authenticated;
revoke all on function ysf.save_lead_label(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function ysf.label_queue(integer, boolean) to authenticated;
grant execute on function ysf.save_lead_label(uuid, text, integer, text) to authenticated;
