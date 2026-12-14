import {getPool} from './database';

// A scheduled job that never fires looks exactly like a job with nothing to do,
// so every run leaves a trace in gymos.messaging_cron_runs. The VM fallback reads
// that trace before deciding to skip, instead of trusting that the site answered.
export type CronRunStatus = 'ok' | 'error';

export async function cronRunStart(name: string, source: string) {
  try {
    await getPool().query(
      `INSERT INTO gymos.messaging_cron_runs(name,last_started_at,last_status,last_source,runs,updated_at)
       VALUES($1,now(),'running',$2,1,now())
       ON CONFLICT(name) DO UPDATE SET
         last_started_at=now(),
         last_status='running',
         last_source=excluded.last_source,
         runs=gymos.messaging_cron_runs.runs+1,
         updated_at=now()`,
      [name, source],
    );
  } catch (error) {
    // The heartbeat must never break the job it describes.
    console.warn('cron heartbeat start failed', error);
  }
}

export async function cronRunFinish(name: string, status: CronRunStatus, detail: {sent?: number; error?: string; skipped?: number | {noConsent: number; phone: number}} = {}) {
  try {
    // The run history lives inside last_detail, which the table already has, so recording
    // it needs no schema change and a deploy can never land ahead of its migration. It keeps
    // 240 entries, about five days of 30-minute ticks: five was not enough to answer "what did
    // last night's run do" by the morning, because the overnight ticks had already pushed it out.
    await getPool().query(
      `UPDATE gymos.messaging_cron_runs SET
         last_finished_at=now(),
         last_status=$2,
         last_sent=COALESCE($3,last_sent),
         last_detail=COALESCE($4::jsonb,'{}'::jsonb) || jsonb_build_object('recent',(
           SELECT COALESCE(jsonb_agg(entry ORDER BY at DESC),'[]'::jsonb) FROM (
             SELECT entry, at FROM (
               SELECT jsonb_build_object('at',now(),'status',$2::text,'source',last_source,
                                         'sent',$3::int,'started',last_started_at) AS entry, now() AS at
               UNION ALL
               SELECT value AS entry, (value->>'at')::timestamptz AS at
                 FROM jsonb_array_elements(COALESCE(last_detail->'recent','[]'::jsonb)) AS value
             ) AS combined
             ORDER BY at DESC LIMIT 240
           ) AS retained
         )),
         updated_at=now()
       WHERE name=$1`,
      [name, status, typeof detail.sent === 'number' ? detail.sent : null, JSON.stringify(detail)],
    );
  } catch (error) {
    console.warn('cron heartbeat finish failed', error);
  }
}

export type CronRunTrace = {
  name: string;
  last_status: string | null;
  last_finished_at: string | null;
  last_started_at: string | null;
  last_source: string | null;
  last_sent: number | null;
  age_seconds: number | null;
  recent: {at: string; status: string; source: string | null; sent: number | null; started: string | null}[];
};

export async function readCronRun(name: string): Promise<CronRunTrace | null> {
  const result = await getPool().query(
    `SELECT name,last_status,last_finished_at,last_started_at,last_source,last_sent,
            COALESCE(last_detail->'recent','[]'::jsonb) AS recent,
            EXTRACT(EPOCH FROM (now()-COALESCE(last_finished_at,last_started_at)))::int AS age_seconds
       FROM gymos.messaging_cron_runs WHERE name=$1`,
    [name],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    name: String(row.name),
    last_status: row.last_status ?? null,
    last_finished_at: row.last_finished_at ? new Date(row.last_finished_at).toISOString() : null,
    last_started_at: row.last_started_at ? new Date(row.last_started_at).toISOString() : null,
    last_source: row.last_source ?? null,
    last_sent: row.last_sent ?? null,
    age_seconds: row.age_seconds === null || row.age_seconds === undefined ? null : Number(row.age_seconds),
    recent: Array.isArray(row.recent) ? row.recent : [],
  };
}

// Which caller ran the job: the Vercel cron, the VM fallback, or an unknown caller.
export function cronSource(request: Request) {
  try {
    const explicit = new URL(request.url).searchParams.get('source');
    if (explicit) return explicit.slice(0, 24);
  } catch {
    // A malformed URL is not worth failing the job over.
  }
  // Legacy Cron Jobs send x-vercel-cron; Schedules send x-vercel-cron-schedule and the
  // vercel-cron user agent. Both count as the platform runner.
  if (request.headers.get('x-vercel-cron') || request.headers.get('x-vercel-cron-schedule')) return 'vercel';
  if ((request.headers.get('user-agent') ?? '').includes('vercel-cron')) return 'vercel';
  return 'unknown';
}
