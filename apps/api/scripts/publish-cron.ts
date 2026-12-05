/**
 * Installs, inspects or removes the database job that publishes scheduled
 * blog posts on time.
 *
 * Why it lives in the database: the API runs as Vercel serverless functions,
 * so BlogScheduler's in-process sweep only runs while a request is being
 * handled, and the Hobby plan has no per-minute Vercel Cron. Supabase ships
 * pg_cron and pg_net, so Postgres itself can wake the site up.
 *
 * Every minute the job checks the blogs table and, only when a scheduled post
 * is due, POSTs the web app's /api/cron/publish route. That route asks the API
 * to publish (validation, revisions and audit all stay in BlogsService) and
 * then refreshes the cached blog pages in the same request. Idle minutes cost
 * one indexed query and no HTTP call.
 *
 * The bearer secret is kept in Supabase Vault, never in the job's SQL text.
 *
 *   bun run cron:publish:install [--site https://www.example.com]
 *   bun run cron:publish:status
 *   bun run cron:publish:remove
 *
 * Needs DIRECT_URL/DATABASE_URL and CRON_SECRET (or REVALIDATE_SECRET) with
 * the same value the deployed web app uses.
 */
import { PrismaService } from '../src/prisma/prisma.service';
import { databaseErrorCode } from '../src/prisma/database-errors';

const JOB = 'portfolio-publish-scheduled';
const VAULT_KEY = 'portfolio_cron_secret';
const DEFAULT_SITE = 'https://www.ashokbhattarai1.com.np';

const args = process.argv.slice(2);
const command = args[0] ?? 'status';
const siteFlag = args.indexOf('--site');
const site = (siteFlag >= 0 ? args[siteFlag + 1] : DEFAULT_SITE)?.replace(
  /\/+$/,
  '',
);
const secret = process.env.CRON_SECRET || process.env.REVALIDATE_SECRET || '';

const prisma = new PrismaService();

/** Errors written by this script; safe to print. Anything else may carry SQL
 *  text that includes the secret, so only its code or class name is shown. */
class SetupError extends Error {}

/** Single-quoted SQL literal. Only used for values this script controls. */
const literal = (value: string) => `'${value.replace(/'/g, "''")}'`;

async function checkRoute(): Promise<string> {
  try {
    const response = await fetch(`${site}/api/cron/publish`, {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401)
      return 'rejected (401): this secret does not match the deployed web app';
    if (!response.ok) return `HTTP ${response.status}`;
    const body = (await response.json()) as { published?: number };
    return `ok (published ${body.published ?? 0} due post(s) just now)`;
  } catch (error) {
    return `unreachable: ${error instanceof Error ? error.message : error}`;
  }
}

async function install() {
  if (!site || !/^https:\/\//.test(site))
    throw new SetupError('Pass the public site with --site https://…');
  if (!secret)
    throw new SetupError(
      'Set CRON_SECRET or REVALIDATE_SECRET in apps/api/.env.',
    );

  /* Checked first so a wrong secret is caught before anything is installed. */
  const route = await checkRoute();
  console.log(`web route ${site}/api/cron/publish: ${route}`);
  if (!route.startsWith('ok'))
    throw new SetupError('Fix the route check first.');

  await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS pg_cron');
  await prisma.$executeRawUnsafe(
    'CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions',
  );

  const existing = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id::text FROM vault.secrets WHERE name = ${literal(VAULT_KEY)}`,
  );
  if (existing[0])
    await prisma.$executeRawUnsafe(
      `SELECT vault.update_secret(${literal(existing[0].id)}::uuid, ${literal(secret)})`,
    );
  else
    await prisma.$executeRawUnsafe(
      `SELECT vault.create_secret(${literal(secret)}, ${literal(VAULT_KEY)}, 'Bearer token for /api/cron/publish')`,
    );

  const body = `
    SELECT net.http_post(
      url := ${literal(`${site}/api/cron/publish`)},
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = ${literal(VAULT_KEY)}
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    )
    WHERE EXISTS (
      SELECT 1 FROM public.blogs
      WHERE status = 'SCHEDULED'
        AND "scheduledAt" <= now()
        AND "deletedAt" IS NULL
    )`;
  /* cron.schedule with an existing name replaces that job, so re-running
     install is safe and picks up a new --site. */
  await prisma.$executeRawUnsafe(
    `SELECT cron.schedule(${literal(JOB)}, '* * * * *', $job$${body}$job$)`,
  );
  console.log(`installed: "${JOB}" runs every minute`);
}

async function status() {
  const jobs = await prisma.$queryRawUnsafe<
    { schedule: string; active: boolean }[]
  >(`SELECT schedule, active FROM cron.job WHERE jobname = ${literal(JOB)}`);
  if (!jobs[0]) {
    console.log('not installed');
    return;
  }
  console.log(
    `job: ${jobs[0].active ? 'active' : 'paused'}, schedule ${jobs[0].schedule}`,
  );
  const runs = await prisma.$queryRawUnsafe<
    { status: string; start_time: Date; return_message: string | null }[]
  >(
    `SELECT d.status, d.start_time, d.return_message
       FROM cron.job_run_details d JOIN cron.job j ON j.jobid = d.jobid
      WHERE j.jobname = ${literal(JOB)}
      ORDER BY d.start_time DESC LIMIT 5`,
  );
  for (const run of runs)
    console.log(
      `  ${run.start_time.toISOString()}  ${run.status}${
        run.status === 'succeeded' ? '' : `  ${run.return_message ?? ''}`
      }`,
    );
  const calls = await prisma.$queryRawUnsafe<
    { status_code: number | null; created: Date; error_msg: string | null }[]
  >(
    `SELECT status_code, created, error_msg FROM net._http_response
      ORDER BY created DESC LIMIT 5`,
  );
  if (calls.length) console.log('recent publish calls:');
  for (const call of calls)
    console.log(
      `  ${call.created.toISOString()}  ${call.status_code ?? call.error_msg}`,
    );
  const due = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT count(*) FROM public.blogs
      WHERE status = 'SCHEDULED' AND "deletedAt" IS NULL`,
  );
  console.log(`scheduled posts waiting: ${due[0]?.count ?? 0}`);
}

async function remove() {
  await prisma.$executeRawUnsafe(
    `SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = ${literal(JOB)}`,
  );
  console.log(`removed "${JOB}" (the Vault secret is left in place)`);
}

try {
  if (command === 'install') await install();
  else if (command === 'remove') await remove();
  else await status();
} catch (error) {
  // Never print connection strings, query dumps or the secret.
  console.error(
    error instanceof SetupError
      ? error.message
      : `failed: ${databaseErrorCode(error) ?? (error instanceof Error ? error.name : 'unknown error')}`,
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
