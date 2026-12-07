-- Parser control panel + Telegram notification log.
create table if not exists ysf.parser_settings (
  id integer primary key default 1 check (id = 1),
  paused boolean not null default false,
  all_categories boolean not null default true,
  pages integer not null default 1 check (pages between 1 and 10),
  queries jsonb not null default '[]'::jsonb,
  run_requested boolean not null default false,
  run_requested_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into ysf.parser_settings (id, queries)
values (
  1,
  (
    select coalesce(jsonb_agg(q), '[]'::jsonb)
    from jsonb_array_elements_text(
      '["ищу мастера","ищу электрика","ищу сантехника","требуется мастер"]'::jsonb
    ) as q
  )
)
on conflict (id) do nothing;

create table if not exists ysf.telegram_send_log (
  id bigserial primary key,
  lead_id uuid not null references ysf.leads(id) on delete cascade,
  chat_id text not null,
  sent_at timestamptz not null default now(),
  unique (lead_id, chat_id)
);

alter table ysf.parser_settings enable row level security;
alter table ysf.telegram_send_log enable row level security;

drop policy if exists "authenticated_read_parser_settings" on ysf.parser_settings;
create policy "authenticated_read_parser_settings" on ysf.parser_settings
  for select to authenticated using (true);

drop policy if exists "authenticated_update_parser_settings" on ysf.parser_settings;
create policy "authenticated_update_parser_settings" on ysf.parser_settings
  for update to authenticated using (true) with check (true);

grant select, update on ysf.parser_settings to authenticated;
grant all on ysf.parser_settings, ysf.telegram_send_log to service_role;
grant usage, select on sequence ysf.telegram_send_log_id_seq to service_role;

create or replace function ysf.reset_source_cursors()
returns integer
language plpgsql
security definer
set search_path = ysf, public
as $$
declare
  removed integer;
begin
  delete from ysf.source_cursors;
  get diagnostics removed = row_count;
  update ysf.source_state set cursor = null, updated_at = now();
  update ysf.parser_settings set run_requested = true, run_requested_at = now(), updated_at = now() where id = 1;
  return removed;
end;
$$;

revoke all on function ysf.reset_source_cursors() from public, anon, authenticated;
grant execute on function ysf.reset_source_cursors() to authenticated;
