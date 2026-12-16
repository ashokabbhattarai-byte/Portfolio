BEGIN;
SET LOCAL lock_timeout='3s';
-- Private, bounded history. All maintenance functions run with the caller's privileges.
CREATE TABLE maintenance.cleanup_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  source text NOT NULL CHECK (source IN ('manual','scheduled')),
  removed jsonb NOT NULL,
  duration_ms integer NOT NULL
);
REVOKE ALL ON maintenance.cleanup_runs FROM PUBLIC;

CREATE INDEX "sessions_expiresAt_idx" ON public.sessions ("expiresAt");
CREATE INDEX "blog_previews_expiresAt_idx" ON public.blog_previews ("expiresAt");

CREATE FUNCTION maintenance.cleanup(source text, max_rows integer DEFAULT 5000)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' SET lock_timeout = '2s' AS $$
DECLARE
  started timestamptz := clock_timestamp();
  cutoff timestamptz := now() - interval '168 hours';
  -- Prisma DateTime columns store UTC without a zone.
  expired_before timestamp := cutoff AT TIME ZONE 'UTC';
  counts jsonb := '{}';
  item record;
  affected bigint;
  job_ids bigint[];
BEGIN
  IF source IS NULL OR source NOT IN ('preview','manual','scheduled')
     OR max_rows IS NULL OR max_rows NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'Invalid maintenance options';
  END IF;
  IF source <> 'preview' AND NOT pg_try_advisory_xact_lock(73621, 43001) THEN
    RETURN jsonb_build_object('busy', true);
  END IF;

  FOR item IN SELECT * FROM (VALUES
    ('sessions','sessions'), ('blog_previews','blogPreviews'), ('publisher_rates','publisherRates')
  ) AS allowed(tbl, label) LOOP
    IF source = 'preview' THEN
      EXECUTE format('SELECT count(*) FROM public.%I WHERE "expiresAt" < $1', item.tbl)
        INTO affected USING expired_before;
    ELSE
      EXECUTE format('DELETE FROM public.%1$I WHERE id IN (
        SELECT id FROM public.%1$I WHERE "expiresAt" < $1
        ORDER BY "expiresAt" LIMIT $2 FOR UPDATE SKIP LOCKED)', item.tbl)
        USING expired_before, max_rows;
      GET DIAGNOSTICS affected = ROW_COUNT;
    END IF;
    counts := counts || jsonb_build_object(item.label, affected);
  END LOOP;

  affected := 0;
  IF to_regclass('cron.job_run_details') IS NOT NULL THEN
    SELECT array_agg(jobid) INTO job_ids FROM cron.job
      WHERE jobname IN ('portfolio-weekly-cleanup','portfolio-publish-due')
        AND database = current_database() AND username = current_user;
    IF source = 'preview' THEN
      SELECT count(*) INTO affected FROM cron.job_run_details
        WHERE jobid = ANY(job_ids) AND end_time < cutoff;
    ELSE
      DELETE FROM cron.job_run_details WHERE runid IN (
        SELECT runid FROM cron.job_run_details
        WHERE jobid = ANY(job_ids) AND end_time < cutoff
        ORDER BY end_time LIMIT max_rows FOR UPDATE SKIP LOCKED);
      GET DIAGNOSTICS affected = ROW_COUNT;
    END IF;
  END IF;
  counts := counts || jsonb_build_object('cronLog',affected);

  IF source <> 'preview' THEN
    INSERT INTO maintenance.cleanup_runs(source, removed, duration_ms)
      VALUES (source, counts, round(extract(epoch FROM clock_timestamp()-started)*1000));
    DELETE FROM maintenance.cleanup_runs WHERE id IN (
      SELECT id FROM maintenance.cleanup_runs ORDER BY id DESC OFFSET 30);
  END IF;
  RETURN counts;
END;
$$;
REVOKE ALL ON FUNCTION maintenance.cleanup(text, integer) FROM PUBLIC;

-- Keep the previous SQL entry point for operators and dry runs.
CREATE OR REPLACE FUNCTION maintenance.weekly_cleanup(
  dry_run boolean DEFAULT false, max_rows integer DEFAULT 5000
) RETURNS jsonb LANGUAGE sql SET search_path = '' AS $$
  SELECT maintenance.cleanup(CASE WHEN dry_run THEN 'preview' ELSE 'manual' END, max_rows)
    || jsonb_build_object('dryRun', dry_run);
$$;

CREATE FUNCTION maintenance.cleanup_stats() RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  schedule_info jsonb;
  history jsonb;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    SELECT jsonb_build_object('enabled',active,'expression',schedule,
      'zone',coalesce(current_setting('cron.timezone', true),'GMT'),
      'lastStatus',(SELECT status FROM cron.job_run_details d WHERE d.jobid=j.jobid
        ORDER BY runid DESC LIMIT 1))
      INTO schedule_info FROM cron.job j WHERE jobname='portfolio-weekly-cleanup'
      AND database=current_database() AND username=current_user;
  END IF;
  SELECT jsonb_agg(jsonb_build_object('completedAt',completed_at,'source',source,
      'removed',removed,'durationMs',duration_ms) ORDER BY id DESC)
    INTO history FROM (SELECT * FROM maintenance.cleanup_runs ORDER BY id DESC LIMIT 5) r;
  RETURN jsonb_build_object('eligible',maintenance.cleanup('preview'),
    'databaseBytes',pg_database_size(current_database()),
    'connections',pg_stat_get_db_numbackends((SELECT oid FROM pg_database WHERE datname=current_database())),
    'schedule',schedule_info,'history',coalesce(history,'[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION maintenance.cleanup_stats() FROM PUBLIC;

-- Reuse the existing named job. Sun/Tue/Thu 20:30 UTC = Mon/Wed/Fri 02:15 Nepal.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('portfolio-weekly-cleanup','30 20 * * 0,2,4',
      $job$SELECT maintenance.cleanup('scheduled')$job$);
  ELSE
    RAISE NOTICE 'No pg_cron. Manual cleanup is available, scheduling is disabled.';
  END IF;
END;
$$;

COMMIT;
