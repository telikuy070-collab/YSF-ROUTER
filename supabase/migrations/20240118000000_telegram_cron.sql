-- Telegram lead alerts every minute; webhook commands are event-driven.
select cron.unschedule(jobid)
from cron.job
where jobname = 'ysf-telegram-notify';

select cron.schedule(
  'ysf-telegram-notify',
  '* * * * *',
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
