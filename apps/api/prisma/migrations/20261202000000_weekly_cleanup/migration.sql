-- Weekly cleanup of records that stopped being usable at least 7 days ago.
--
-- Never touches content or history: blogs, revisions, images, likes, views,
-- page_views, audit_events, publishing_requests and keys are all left alone.
-- Revoked sessions stay until they expire, because refresh-token replay
-- detection needs to recognise them while the token could still be presented.
--
-- Lives in its own schema so the Supabase Data API does not expose it.
CREATE SCHEMA IF NOT EXISTS maintenance;
REVOKE ALL ON SCHEMA maintenance FROM PUBLIC;

-- dry_run = true only counts. Each table is capped per run, so one run can
-- never hold locks for long; anything left over goes next week.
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
      EXECUTE 'DELETE FROM cron.job_run_details WHERE end_time < now() - interval ''30 days''';
      GET DIAGNOSTICS n_cron = ROW_COUNT;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'dryRun', dry_run, 'sessions', n_sessions, 'blogPreviews', n_previews,
    'publisherRates', n_rates, 'cronLog', n_cron);
END;
$$;
REVOKE ALL ON FUNCTION maintenance.weekly_cleanup(boolean, integer) FROM PUBLIC;

-- Sunday 20:30 UTC (Monday 02:15 in Nepal). Plain Postgres, as used in CI and
-- local databases, has no pg_cron, so only the schedule is skipped there.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule(
      'portfolio-weekly-cleanup', '30 20 * * 0',
      'SELECT maintenance.weekly_cleanup()');
  ELSE
    RAISE NOTICE 'pg_cron is unavailable; weekly cleanup was not scheduled.';
  END IF;
END;
$$;
