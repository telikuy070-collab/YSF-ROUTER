-- Telegram userbot subscriptions. Managed from the cabinet and the owner bot.
create table if not exists ysf.telegram_chats (
  id bigserial primary key,
  chat_ref text not null unique,
  chat_id text,
  username text,
  title text,
  enabled boolean not null default true,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'error', 'disabled')),
  last_error text,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists telegram_chats_enabled_idx on ysf.telegram_chats (enabled, status);

alter table ysf.telegram_chats enable row level security;

drop policy if exists "authenticated_all_telegram_chats" on ysf.telegram_chats;
create policy "authenticated_all_telegram_chats" on ysf.telegram_chats
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete on ysf.telegram_chats to authenticated;
grant all on ysf.telegram_chats to service_role;
grant usage, select on sequence ysf.telegram_chats_id_seq to authenticated, service_role;
