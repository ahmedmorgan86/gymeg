import { getPool } from './database';

/**
 * Incidents for the public status page, written by the checks that already run.
 *
 * /api/health calls recordHealth('ok') or ('down'); /api/internal/uptime-alert calls
 * it with 'slow' or 'down' when the uptime job reports one. One incident is open at
 * a time (a partial unique index enforces it): the site is either answering or it is
 * not. The first healthy call closes the open incident, so an incident's end is the
 * moment the site actually came back, not the moment someone edited a page.
 *
 * Every call is guarded and never throws: a monitoring write must not be able to
 * break the health check it is describing.
 */
export type HealthState = 'ok' | 'slow' | 'down';

export async function recordHealth(state: HealthState, detail = ''): Promise<void> {
  try {
    const client = await getPool().connect();
    try {
      if (state === 'ok') {
        await client.query('UPDATE gymos.service_incidents SET ended_at=now() WHERE ended_at IS NULL');
        return;
      }
      await client.query(
        `INSERT INTO gymos.service_incidents(kind,detail)
         SELECT $1,$2 WHERE NOT EXISTS(SELECT 1 FROM gymos.service_incidents WHERE ended_at IS NULL)`,
        [state, String(detail).slice(0, 200)],
      );
      await client.query('UPDATE gymos.service_incidents SET last_seen_at=now() WHERE ended_at IS NULL');
    } finally {
      client.release();
    }
  } catch {
    /* the table may not exist yet on a target that has not run the migration */
  }
}
