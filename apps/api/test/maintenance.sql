-- Run only on a newly migrated disposable database without pg_cron.
-- The synthetic cron catalog also makes this fail closed on a Supabase project.
\set ON_ERROR_STOP on
BEGIN;
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobid bigint, jobname text, database text DEFAULT current_database(),
  username text DEFAULT current_user, active boolean DEFAULT true, schedule text DEFAULT '30 20 * * 0,2,4');
CREATE TABLE cron.job_run_details (runid bigint PRIMARY KEY, jobid bigint, end_time timestamptz, status text);
INSERT INTO cron.job(jobid,jobname) VALUES (1,'portfolio-weekly-cleanup'),(2,'portfolio-publish-due'),(3,'another-job');
INSERT INTO cron.job_run_details VALUES (1,1,now()-interval '8 days','succeeded'),
 (2,2,now()-interval '9 days','succeeded'),(3,3,now()-interval '8 days','succeeded'),(4,1,NULL,'running');
INSERT INTO users(id,email,name,"passwordHash","updatedAt") VALUES ('test','test@example.invalid','Example','unused',now());
INSERT INTO blogs(id,slug,title,excerpt,content,"updatedAt") VALUES ('test','test','Title','Excerpt','Content',now());
INSERT INTO sessions(id,"userId","refreshHash","expiresAt","revokedAt")
 SELECT n::text,'test',n::text,(now() AT TIME ZONE 'UTC')-n*interval '1 day',now() FROM unnest(ARRAY[-1,6,8,10]) n;
INSERT INTO blog_previews(id,"blogId","tokenHash","expiresAt")
 SELECT id,'test',id,"expiresAt" FROM sessions;
INSERT INTO publisher_rates(id,"expiresAt") SELECT id,"expiresAt" FROM sessions;
DO $$
DECLARE
  before_run jsonb := maintenance.cleanup_stats();
  expected jsonb := '{"sessions":2,"publisherRates":2,"blogPreviews":2,"cronLog":2}';
BEGIN
  ASSERT before_run->'eligible'=expected;
  ASSERT before_run#>>'{schedule,lastStatus}'='running';
  ASSERT maintenance.cleanup('preview')=expected;
  ASSERT maintenance.cleanup('scheduled',1)='{"sessions":1,"publisherRates":1,"blogPreviews":1,"cronLog":1}'::jsonb;
  ASSERT maintenance.cleanup('manual')='{"sessions":1,"publisherRates":1,"blogPreviews":1,"cronLog":1}'::jsonb;
  ASSERT maintenance.cleanup('preview')='{"sessions":0,"publisherRates":0,"blogPreviews":0,"cronLog":0}'::jsonb;
  ASSERT (SELECT count(*) FROM sessions WHERE id IN ('-1','6'))=2;
  ASSERT (SELECT count(*) FROM blog_previews)=2 AND (SELECT count(*) FROM publisher_rates)=2;
  ASSERT (SELECT count(*) FROM cron.job_run_details WHERE runid IN (3,4))=2;
  ASSERT EXISTS(SELECT FROM blogs WHERE id='test') AND EXISTS(SELECT FROM users WHERE id='test');
  ASSERT maintenance.cleanup_stats()#>>'{history,0,source}'='manual';
  ASSERT maintenance.cleanup_stats()#>>'{history,1,source}'='scheduled';
  FOR i IN 1..31 LOOP PERFORM maintenance.cleanup('manual'); END LOOP;
  ASSERT (SELECT count(*) FROM maintenance.cleanup_runs)=30;
  ASSERT jsonb_array_length(maintenance.cleanup_stats()->'history')=5;
END $$;
ROLLBACK;
