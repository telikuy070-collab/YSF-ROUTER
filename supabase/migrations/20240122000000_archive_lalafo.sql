-- Archive all existing Lalafo leads (source='lalafo') - do not delete, just mark as archived
-- and disable Lalafo source in sources registry

-- First, archive all leads from Lalafo source
update ysf.leads
set status = 'archived',
    updated_at = now()
where source = 'lalafo'
  and status != 'archived';

-- Archive legacy listings from Lalafo (listings use active/closed/expired)
update ysf.listings
set status = 'closed',
    updated_at = now()
where source = 'lalafo'
  and status != 'closed';

-- Mark legacy raw items as processed so the new classifier never reprocesses them\nupdate ysf.raw_items\nset processed_at = now()\nwhere source = 'lalafo'\n  and processed_at is null;\n\n-- Disable Lalafo source in registry (insert if not exists, then disable)
insert into ysf.sources (key, name, kind, enabled, status, config)
values ('lalafo', 'Lalafo (архив)', 'web', false, 'disabled', '{"archived": true}'::jsonb)
on conflict (key) do update set
  enabled = false,
  status = 'disabled',
  config = '{"archived": true}'::jsonb,
  updated_at = now();

-- Remove Lalafo from parser_settings default queries (they're Lalafo-specific)
-- Note: parser_settings is kept for backward compatibility but will be repurposed
update ysf.parser_settings
set queries = '[]'::jsonb,
    updated_at = now()
where id = 1;

-- Clear Lalafo cron jobs (they will be removed from cron.sql in next migration)
-- This is a marker; actual cron.unschedule happens in the cron migration
comment on table ysf.parser_settings is 'Legacy Lalafo parser settings - repurposed for source-aware config';