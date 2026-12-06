-- Owner-only labeling workflow for the golden set.
create or replace function ysf.label_queue(p_limit integer default 100)
returns table (
  id uuid,
  raw_text text,
  intent text,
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
    l.city,
    l.source,
    exists (select 1 from ysf.lead_contacts c where c.lead_id = l.id and c.kind = 'phone') as has_phone,
    (l.geom is not null) as has_location
  from ysf.leads l
  where l.duplicate_of is null
    and not exists (
      select 1 from ysf.lead_labels b
      where b.lead_id = l.id and b.labeler = 'owner'
    )
  order by l.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

create or replace function ysf.save_lead_label(p_lead_id uuid, p_intent text)
returns void
language plpgsql
security definer
set search_path = ysf, public
as $$
begin
  if p_intent not in ('demand', 'supply', 'spam', 'ambiguous') then
    raise exception 'invalid intent: %', p_intent using errcode = '22023';
  end if;
  insert into ysf.lead_labels (lead_id, labeler, intent_gold, labeled_at)
  values (p_lead_id, 'owner', p_intent, now())
  on conflict (lead_id, labeler)
  do update set intent_gold = excluded.intent_gold, labeled_at = now();
end;
$$;

create or replace function ysf.label_stats()
returns jsonb
language sql
stable
security definer
set search_path = ysf, public
as $$
  select jsonb_build_object(
    'total', (select count(*) from ysf.leads where duplicate_of is null),
    'owner_labeled', (select count(*) from ysf.lead_labels where labeler = 'owner'),
    'bootstrap_labeled', (select count(*) from ysf.lead_labels where labeler like 'bootstrap%')
  );
$$;

revoke all on function ysf.label_queue(integer) from public, anon, authenticated;
revoke all on function ysf.save_lead_label(uuid, text) from public, anon, authenticated;
revoke all on function ysf.label_stats() from public, anon, authenticated;
grant execute on function ysf.label_queue(integer) to authenticated;
grant execute on function ysf.save_lead_label(uuid, text) to authenticated;
grant execute on function ysf.label_stats() to authenticated;
