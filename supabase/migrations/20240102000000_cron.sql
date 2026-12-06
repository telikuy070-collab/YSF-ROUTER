-- Cron jobs. The secret is stored in Supabase Vault as ysf_cron_secret.
-- Edge Functions compare the Authorization header with the same CRON_SECRET.

select cron.unschedule(jobid)
from cron.job
where jobname in ('ysf-orchestrator', 'ysf-geocode', 'ysf-categorize', 'ysf-send-push');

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

select cron.schedule(
  'ysf-geocode',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://rwomyxijfhvuresbbfwj.supabase.co/functions/v1/geocode',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ysf_cron_secret' limit 1),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'ysf-categorize',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://rwomyxijfhvuresbbfwj.supabase.co/functions/v1/categorize',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ysf_cron_secret' limit 1),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);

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
