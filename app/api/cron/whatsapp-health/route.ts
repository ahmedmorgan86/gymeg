import {getPool} from '../../../lib/database';
import {reply} from '../../../lib/server-workspace';
import {cronAuthorized} from '../../../lib/cron-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * Aggregate health of the WhatsApp send path, for the watchdog. Authenticated with the
 * same cron secret as the other cron routes, so nothing club-specific is public.
 *
 * It reports the path that actually sends: the WPPConnect outbox. The heartbeat's sent
 * counter covers only the Meta Cloud API, which no club uses, so a day with real
 * messages still reads zero there. This route never returns a member, a phone number or
 * a message body — only counts, ages, statuses and error codes.
 */
export async function GET(request: Request) {
  if (!(await cronAuthorized(request))) return reply({error: 'forbidden'}, 403);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.messaging_worker','1',true)");
    const rows = (
      await client.query(`
        WITH due AS (
          SELECT o.owner_id, o.branch,
                 count(*) FILTER (WHERE o.status = 'pending' AND o.scheduled_at <= now()) AS pending,
                 min(o.scheduled_at) FILTER (WHERE o.status = 'pending' AND o.scheduled_at <= now()) AS oldest_pending,
                 count(*) FILTER (WHERE o.status = 'sent' AND o.sent_at > now() - interval '24 hours') AS sent_24h,
                 max(o.sent_at) AS last_sent_at,
                 count(*) FILTER (WHERE o.status = 'failed' AND o.updated_at > now() - interval '24 hours') AS failed_24h,
                 max(o.updated_at) FILTER (WHERE o.status = 'failed' AND o.updated_at > now() - interval '24 hours') AS newest_failure_at,
                 (array_agg(o.error_code ORDER BY o.updated_at DESC) FILTER (WHERE o.status = 'failed' AND o.updated_at > now() - interval '24 hours'))[1] AS newest_failure_code,
                 count(*) FILTER (WHERE o.scheduled_at > now() - interval '24 hours') AS due_24h
          FROM gymos.whatsapp_outbox o
          WHERE o.owner_id IN (
            SELECT owner_id FROM gymos.whatsapp_provider_connections WHERE provider = 'wppconnect'
          )
          GROUP BY o.owner_id, o.branch
        )
        SELECT d.owner_id, d.branch, d.pending, d.sent_24h, d.failed_24h, d.due_24h,
               d.last_sent_at, d.newest_failure_at, d.newest_failure_code,
               round(extract(epoch FROM (now() - d.oldest_pending)) / 60) AS oldest_pending_minutes,
               c.status AS session_status, c.last_connected_at, c.last_error,
               round(extract(epoch FROM (now() - c.last_connected_at)) / 60) AS session_age_minutes
        FROM due d
        LEFT JOIN gymos.whatsapp_provider_connections c
          ON c.owner_id = d.owner_id AND c.branch = d.branch AND c.provider = 'wppconnect'
        ORDER BY d.owner_id, d.branch
        LIMIT 200
      `)
    ).rows;
    // A club whose plan lookup fell back to all-features-on is reported here, not only in
    // the server log, so it is visible to whoever watches this route. Empty when
    // commercial mode is off or the commercial tables are not present.
    let planFallbacks:{owner:string;source:string}[]=[];
    if(process.env.GYMOS_COMMERCIAL==='1'){
      try{
        planFallbacks=(await client.query(`
          SELECT t.storage_key AS owner,
                 CASE WHEN l.plan_id IS NULL OR p.id IS NULL OR p.features IS NULL THEN 'no-plan' ELSE 'unreadable' END AS source
          FROM gymos.tenants t
          LEFT JOIN gymos.tenant_licenses l ON l.tenant_id = t.id
          LEFT JOIN gymos.commercial_plans p ON p.id = l.plan_id
          WHERE l.plan_id IS NULL OR p.id IS NULL OR p.features IS NULL
          LIMIT 200
        `)).rows as {owner:string;source:string}[];
      }catch{planFallbacks=[];}
    }
    // The last few rows of each club's outbox, so a receipt can be read without a browser:
    // the delivery columns are the phone's own ack, written later than the send, and a
    // watchdog that only sees counts cannot tell a delivered message from an accepted one.
    // Still no phone number and no body: the row carries the member id the club already
    // knows, and the status columns.
    // Never fatal: the counts above are what the watchdog alerts on, and a fault in this
    // extra read must not turn the whole route into a 503 and blind the watchdog.
    let recent: Record<string, unknown>[] = [];
    try {
      recent = (await client.query(`
        SELECT owner_id, branch, id, member_id, status, scheduled_at, sent_at,
               delivery_status, delivery_updated_at, error_code, provider_id IS NOT NULL AS has_provider_id
        FROM gymos.whatsapp_outbox
        WHERE scheduled_at > now() - interval '24 hours'
        ORDER BY scheduled_at DESC
        LIMIT 200
      `)).rows as Record<string, unknown>[];
    } catch {
      recent = [];
    }
    const byClub = new Map<string, Record<string, unknown>[]>();
    for (const row of recent) {
      const key = `${row.owner_id}|${row.branch}`;
      const list = byClub.get(key) ?? [];
      if (list.length < 5) list.push(row);
      byClub.set(key, list);
    }
    // Who a reminder should reach in the next week: consented, live, expiring soon. Without
    // this the watchdog cannot tell a quiet club from an enqueue path that stopped working,
    // because both look like a day with no rows.
    const dueSoon = new Map<string, number>();
    try {
      const rows = (await client.query(`
        SELECT s.user_id AS owner, COALESCE(m->>'branch','') AS branch, count(*)::int AS n
        FROM gymos.gym_states s
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE((s.payload::jsonb)->'members','[]'::jsonb)) m
        WHERE COALESCE((m->>'archived')::boolean,false) = false
          AND COALESCE((m->>'demo')::boolean,false) = false
          AND (m->'whatsapp'->>'enabled')::boolean IS TRUE
          AND CASE WHEN (m->>'expires') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
                   THEN (m->>'expires')::date END <= current_date + 7
        GROUP BY 1, 2
      `)).rows as {owner: string; branch: string; n: number}[];
      for (const row of rows) dueSoon.set(`${row.owner}|${row.branch}`, row.n);
    } catch {
      dueSoon.clear();
    }

    const clubs = (rows as Record<string, unknown>[]).map((club) => ({
      ...club,
      recent: byClub.get(`${club.owner_id}|${club.branch}`) ?? [],
      due_soon: dueSoon.get(`${club.owner_id}|${club.branch}`) ?? 0,
    }));
    // Whether receipts arrive at all. A send the provider accepted and a phone's ack are two
    // different facts, and a wrong webhook URL, a rejected signature and an unparsed event all
    // look identical from the counts above. These two breakdowns tell them apart: manual-chat
    // messages carry the same ack through the same route, so if those have delivered or read
    // rows and the outbox has none, the ack arrives and the outbox match is what is broken.
    let receipts: Record<string, unknown> = {};
    try {
      const outboxReceipts = (await client.query(`
        SELECT COALESCE(delivery_status, 'none') AS receipt, count(*)::int AS n
        FROM gymos.whatsapp_outbox
        WHERE updated_at > now() - interval '30 days'
        GROUP BY 1 ORDER BY 1
      `)).rows;
      const messageStatuses = (await client.query(`
        SELECT status, count(*)::int AS n, max(created_at) AS newest
        FROM gymos.whatsapp_messages
        WHERE provider = 'wppconnect' AND created_at > now() - interval '30 days'
        GROUP BY 1 ORDER BY 1
      `)).rows;
      // Whether any ack has landed in the last day at all. The breakdown above counts rows,
      // not movement: a single delivered row from three weeks ago would read the same as
      // acks arriving today. This is the number that moves the moment the path works.
      const acks = (await client.query(`
        SELECT count(*)::int AS acks_24h, max(delivery_updated_at) AS newest_ack
        FROM gymos.whatsapp_outbox
        WHERE delivery_status IS NOT NULL AND delivery_updated_at > now() - interval '24 hours'
      `)).rows[0];
      receipts = {outbox: outboxReceipts, messages: messageStatuses, acks};
    } catch {
      receipts = {error: 'unavailable'};
    }
    await client.query('COMMIT');
    return reply({checked_at: new Date().toISOString(), clubs, receipts, plan_fallbacks: planFallbacks}, 200);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return reply({error: 'unavailable', detail: error instanceof Error ? error.message.slice(0, 120) : 'unknown'}, 503);
  } finally {
    client.release();
  }
}
