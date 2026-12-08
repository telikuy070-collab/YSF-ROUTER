-- Cron jobs. The secret is stored in Supabase Vault as ysf_cron_secret.
-- Edge Functions compare the Authorization header with the same CRON_SECRET.

-- Remove old Lalafo-specific cron jobs
select cron.unschedule(jobid)
from cron.job
where jobname in (
  'ysf-orchestrator', 'ysf-geocode', 'ysf-categorize', 'ysf-send-push',
  'ysf-lalafo-fetch', 'ysf-telegram-notify'
);

-- Generic orchestrator: runs every 5 minutes, dispatches to source workers
select cron.schedule(
  'ysf-orchestrator',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://rwomyxijfhvuresbbfwj.supabase.co/functions/v1/orchestrator',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ysf_cron_secret' limit 1),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Source health check: every 10 minutes
select cron.schedule(
  'ysf-source-health',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://rwomyxijfhvuresbbfwj.supabase.co/functions/v1/source_health',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ysf_cron_secret' limit 1),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Digital demand classifier: every 15 minutes (processes new raw_items)
select cron.schedule(
  'ysf-classify-digital',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://rwomyxijfhvuresbbfwj.supabase.co/functions/v1/classify_digital',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ysf_cron_secret' limit 1),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Push notifications: every minute (quiet hours handled in function)
select cron.schedule(
  'ysf-send-push',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://rwomyxijfhvuresbbfwj.supabase.co/functions/v1/send_push',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ysf_cron_secret' limit 1),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Telegram notify: every 5 minutes (separate from push)
select cron.schedule(
  'ysf-telegram-notify',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://rwomyxijfhvuresbbfwj.supabase.co/functions/v1/telegram_notify',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ysf_cron_secret' limit 1),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
