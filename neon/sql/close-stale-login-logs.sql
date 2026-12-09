-- Run this once on the Aiven PostgreSQL database that contains
-- public.b3_log_login. It only records logout timestamps; it does not
-- revoke or otherwise change the user's application session.

CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'close-stale-login-logs-every-minute';

SELECT cron.schedule(
  'close-stale-login-logs-every-minute',
  '* * * * *',
  'UPDATE public.b3_log_login
   SET tanggal_logout = ((last_seen_at + interval ''1 minute'') AT TIME ZONE ''Asia/Jakarta'')::date,
       waktu_logout = ((last_seen_at + interval ''1 minute'') AT TIME ZONE ''Asia/Jakarta'')::time
   WHERE tanggal_logout IS NULL
     AND waktu_logout IS NULL
     AND last_seen_at IS NOT NULL
     AND last_seen_at <= now() - interval ''1 minute'''
);
