-- Every minute: if a scheduled article is due, ask the API to publish it.
-- The due check is a local query, so idle minutes cost no API calls.
--
-- The API secret lives in Supabase Vault as 'portfolio_publish_secret' and is
-- never part of this file or of the cron command. Without it, nothing is sent.
CREATE OR REPLACE FUNCTION maintenance.trigger_due_publish()
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  utc timestamp := now() AT TIME ZONE 'UTC';
  oldest timestamp;
  secret text;
BEGIN
  SELECT min("scheduledAt") INTO oldest FROM public.blogs
  WHERE status = 'SCHEDULED' AND "scheduledAt" <= utc AND "deletedAt" IS NULL;
  IF oldest IS NULL THEN RETURN 'idle'; END IF;

  -- After ten minutes of failing, slow down to one attempt per ten minutes.
  IF oldest < utc - interval '10 minutes' AND extract(minute FROM utc)::int % 10 <> 0 THEN
    RETURN 'waiting';
  END IF;

  IF to_regclass('vault.decrypted_secrets') IS NULL
     OR to_regnamespace('net') IS NULL THEN RETURN 'unavailable'; END IF;
  EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1'
    INTO secret USING 'portfolio_publish_secret';
  IF secret IS NULL THEN RETURN 'no secret'; END IF;

  EXECUTE 'SELECT net.http_post(url := $1, body := ''{}''::jsonb, headers := $2, timeout_milliseconds := 30000)'
    USING 'https://api.ashokbhattarai1.com.np/api/blogs/cron/publish',
      jsonb_build_object('Content-Type', 'application/json',
        'x-revalidate-secret', secret);
  RETURN 'sent';
END;
$$;
REVOKE ALL ON FUNCTION maintenance.trigger_due_publish() FROM PUBLIC;

-- The job above adds 1440 log rows a day, so keep 7 days of the log, not 30.
CREATE OR REPLACE FUNCTION maintenance.weekly_cleanup(
  dry_run boolean DEFAULT false,
  max_rows integer DEFAULT 5000
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
SET lock_timeout = '5s'
SET statement_timeout = '60s'
AS $$
DECLARE
  -- Prisma stores UTC in timestamp-without-time-zone columns.
  cutoff timestamp := (now() AT TIME ZONE 'UTC') - interval '7 days';
  n_sessions bigint;
  n_previews bigint;
  n_rates bigint;
  n_cron bigint := 0;
BEGIN
  IF dry_run THEN
    SELECT count(*) INTO n_sessions FROM public.sessions WHERE "expiresAt" < cutoff;
    SELECT count(*) INTO n_previews FROM public.blog_previews WHERE "expiresAt" < cutoff;
    SELECT count(*) INTO n_rates FROM public.publisher_rates WHERE "expiresAt" < cutoff;
  ELSE
    DELETE FROM public.sessions WHERE id IN (
      SELECT id FROM public.sessions WHERE "expiresAt" < cutoff
      ORDER BY "expiresAt" LIMIT max_rows FOR UPDATE SKIP LOCKED);
    GET DIAGNOSTICS n_sessions = ROW_COUNT;

    DELETE FROM public.blog_previews WHERE id IN (
      SELECT id FROM public.blog_previews WHERE "expiresAt" < cutoff
      ORDER BY "expiresAt" LIMIT max_rows FOR UPDATE SKIP LOCKED);
    GET DIAGNOSTICS n_previews = ROW_COUNT;

    DELETE FROM public.publisher_rates WHERE id IN (
      SELECT id FROM public.publisher_rates WHERE "expiresAt" < cutoff
      ORDER BY "expiresAt" LIMIT max_rows FOR UPDATE SKIP LOCKED);
    GET DIAGNOSTICS n_rates = ROW_COUNT;

    -- pg_cron keeps its own run log forever unless it is trimmed.
    IF to_regclass('cron.job_run_details') IS NOT NULL THEN
      EXECUTE 'DELETE FROM cron.job_run_details WHERE end_time < now() - interval ''7 days''';
      GET DIAGNOSTICS n_cron = ROW_COUNT;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'dryRun', dry_run, 'sessions', n_sessions, 'blogPreviews', n_previews,
    'publisherRates', n_rates, 'cronLog', n_cron);
END;
$$;
REVOKE ALL ON FUNCTION maintenance.weekly_cleanup(boolean, integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    PERFORM cron.schedule(
      'portfolio-publish-due', '* * * * *',
      'SELECT maintenance.trigger_due_publish()');
  ELSE
    RAISE NOTICE 'pg_cron or pg_net is unavailable; publishing was not scheduled.';
  END IF;
END;
$$;
