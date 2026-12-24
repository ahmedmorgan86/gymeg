import { getPool } from '../../../../lib/database';
import { reply } from '../../../../lib/server-workspace';
import { automatedRowWindowOk } from '../../../../lib/whatsapp-quiet-hours';
import { clubDay } from '../../../../lib/club-day';
import { verifyWorkerRequest } from '../../../../lib/wppconnect';
import { sendPaused, workerBridge } from '../../../../lib/whatsapp-bridge';
import { sweepApprovedPulse, syncManualRemindersToWppOutbox, whatsappPhoneDigest } from '../../../../lib/whatsapp-server';

export const maxDuration = 60;


// Optional long-poll (off unless GYMEG_WORKER_LONGPOLL_MS is set). While nothing is
// waiting for the worker, hold the request open and check with one cheap query every
// few seconds. This cuts function invocations and CPU without touching the worker.
// The hold is skipped while a session is pairing so QR codes and status stay quick.
const LONGPOLL_MAX_MS = 20_000;
const LONGPOLL_STEP_MS = 3_000;

function longPollBudgetMs() {
  const raw = Number(process.env.GYMEG_WORKER_LONGPOLL_MS || 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(raw, LONGPOLL_MAX_MS);
}

/** Returns true when the worker has something to do, or when a session is mid-pairing. */
async function workerHasWork(bridge: string): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.messaging_worker','1',true)");
    const row = (
      await client.query(`
        SELECT (
          EXISTS (
            SELECT 1 FROM gymos.whatsapp_provider_connections
            WHERE provider = $1
              AND (
                desired_action <> 'none'
                OR status IN ('STARTING', 'WAITING_FOR_QR', 'CONNECTING', 'RECONNECTING')
                OR (status = 'CONNECTED' AND updated_at < now() - interval '5 minutes')
                OR (status IN ('DISCONNECTED', 'FAILED') AND updated_at < now() - interval '60 seconds')
              )
          )
          OR EXISTS (
            SELECT 1 FROM gymos.whatsapp_outbox o
            JOIN gymos.whatsapp_provider_connections c
              ON c.owner_id = o.owner_id AND c.branch = o.branch
            LEFT JOIN gymos.gym_states s ON s.user_id = o.owner_id
            WHERE o.provider = $1 AND o.status = 'pending'
              AND o.scheduled_at <= now() AND ${automatedRowWindowOk('o', 's')} AND c.provider = $1 AND c.status = 'CONNECTED'
          )
        ) AS busy
      `, [bridge])
    ).rows[0];
    await client.query('COMMIT');
    return row?.busy === true;
  } catch {
    await client.query('ROLLBACK').catch(() => {});
    return true;
  } finally {
    client.release();
  }
}

async function holdWhileIdle(budgetMs: number, signal: AbortSignal, bridge: string) {
  const until = Date.now() + budgetMs;
  while (Date.now() < until && !signal.aborted) {
    if (await workerHasWork(bridge)) return;
    await new Promise((resolve) => setTimeout(resolve, Math.min(LONGPOLL_STEP_MS, Math.max(0, until - Date.now()))));
  }
}
const AUTO_SYNC_INTERVAL_MS = 5 * 60_000;

/**
 * Always-On Worker Pull endpoint:
 * - Returns pending session lifecycle commands (connect / disconnect / status)
 * - Atomically claims due WPPConnect outbox jobs (respecting opt-outs & per-club daily limits)
 */
export async function GET(request: Request) {
  // Which bridge this worker is. It says so on every pull; a worker that does not say is the
  // active one. A worker only ever receives rows stamped with its own bridge, and rows for the
  // other bridge stay pending, so the number can never be driven by two senders at once.
  const bridge = workerBridge(request.headers.get('x-whatsapp-bridge'));
  if (!verifyWorkerRequest(request, '')) {
    return reply({ error: 'forbidden' }, 403);
  }

  const holdMs = longPollBudgetMs();
  if (holdMs > 0) {
    await holdWhileIdle(holdMs, request.signal, bridge).catch(() => {});
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.messaging_worker','1',true)");

    const sessionCommands = (
      await client.query(`
        SELECT owner_id AS "ownerId", branch, session_id AS "sessionId", pairing_phone AS "pairingPhone",
               CASE WHEN desired_action = 'none' THEN 'status' ELSE desired_action END AS action
        FROM gymos.whatsapp_provider_connections
        WHERE provider = $1
          AND (
            desired_action <> 'none'
            OR (status IN ('STARTING', 'WAITING_FOR_QR', 'CONNECTING', 'RECONNECTING') AND updated_at < now() - interval '20 seconds')
            -- Reconcile every known session every five minutes. A number that is
            -- still linked on the phone, or one whose session dropped while the app
            -- was idle, must show its real state without the owner pressing connect.
            OR (status = 'CONNECTED' AND updated_at < now() - interval '5 minutes')
            -- A session that just failed or dropped is usually the one the owner is
            -- looking at, and the phone can finish pairing after the worker gave up.
            OR (status IN ('DISCONNECTED', 'FAILED') AND updated_at < now() - interval '60 seconds')
          )
        ORDER BY updated_at ASC
        LIMIT 20
      `, [bridge])
    ).rows;

    // Sending paused stops the claim and nothing else: the rows stay pending in the order they
    // were queued, and session reconciliation below keeps running so the number stays linked and
    // inbound messages keep arriving.
    const jobs = sendPaused() ? [] : (
      await client.query(`
        SELECT o.owner_id, o.id, o.branch, o.member_id, o.payload, c.session_id, c.daily_limit, c.sent_today, c.sent_day
        FROM gymos.whatsapp_outbox o
        JOIN gymos.whatsapp_provider_connections c
          ON c.owner_id = o.owner_id AND c.branch = o.branch
        LEFT JOIN gymos.gym_states s ON s.user_id = o.owner_id
        WHERE o.provider = $1
          AND o.status = 'pending'
          AND o.scheduled_at <= now()
          AND ${automatedRowWindowOk('o', 's')}
          -- Sales desk rows only: a 10:00-20:00 Cairo window of their own, and the contact's own
          -- state as the allowlist. Every other branch is untouched by both clauses.
          AND (o.branch <> 'sales' OR (EXTRACT(hour FROM now() AT TIME ZONE 'Africa/Cairo') BETWEEN 10 AND 19))
          AND (o.branch <> 'sales' OR EXISTS (
                SELECT 1 FROM gymos_sales.sales_contacts sc
                 WHERE sc.owner_id = o.owner_id
                   AND sc.phone_hash = gymos_sales.phone_digest(o.payload->>'to')
                   AND sc.state = 'active'))
          AND c.provider = $1
          AND c.status = 'CONNECTED'
        ORDER BY o.scheduled_at ASC
        FOR UPDATE OF o SKIP LOCKED
        LIMIT 20
      `, [bridge])
    ).rows;

    const today = clubDay();
    const outboxJobs: Array<{ ownerId: string; id: string; sessionId: string; to: string; text: string }> = [];

    for (const j of jobs) {
      const sentToday = j.sent_day === today ? Number(j.sent_today || 0) : 0;
      if (sentToday >= Number(j.daily_limit || 250)) {
        continue;
      }

      const to = String(j.payload?.to ?? '');
      const text = String(j.payload?.text ?? '');
      // A sales row's decision is its contact's own state (already applied by the claim query above),
      // never the club's opt-out list: that list is read for the club too, so consulting it here would
      // cancel a gym silently or opt it out of its own club's messaging.
      const isSales = j.branch === 'sales';
      const phoneDigest = !isSales && to ? whatsappPhoneDigest(to) : null;
      const optedOut = phoneDigest
        ? (await client.query('SELECT gymos.whatsapp_opted_out($1,$2) AS out', [j.owner_id, phoneDigest])).rows[0]?.out === true
        : false;

      if (optedOut || !to || !text) {
        await client.query(
          "UPDATE gymos.whatsapp_outbox SET status='cancelled', error_code='opted_out_or_invalid', updated_at=now() WHERE owner_id=$1 AND id=$2",
          [j.owner_id, j.id]
        );
        continue;
      }

      await client.query(
        "UPDATE gymos.whatsapp_outbox SET status='sending', session_id=$3, attempted_at=now(), updated_at=now() WHERE owner_id=$1 AND id=$2",
        [j.owner_id, j.id, j.session_id]
      );
      outboxJobs.push({
        ownerId: j.owner_id,
        id: j.id,
        sessionId: j.session_id,
        to,
        text,
      });
    }

    const connectedOwners = (
      await client.query(
        "SELECT DISTINCT owner_id FROM gymos.whatsapp_provider_connections WHERE provider = $1 AND status = 'CONNECTED' LIMIT 20",
        [bridge],
      )
    ).rows as Array<{ owner_id: string }>;

    await client.query('COMMIT');

    for (const row of connectedOwners) {
      // One sweep per interval across the fleet, claimed in the database instead of in this
      // instance's memory. The Map guard let every instance sweep its own turn and forgot
      // everything on each deploy, which measured as one pull a minute against an intended one
      // every five. The claim uses the database clock, so two instances cannot both take it and
      // a second one cannot take it two minutes later.
      const claimed = await getPool()
        .query('SELECT gymos.whatsapp_sync_claim($1,$2) AS ok', [row.owner_id, Math.floor(AUTO_SYNC_INTERVAL_MS / 1000)])
        .then(r => (r.rows[0] as { ok?: boolean } | undefined)?.ok === true)
        .catch(() => false);
      if (claimed) {
        // The worker polls about every minute, so this keeps reminders and approved Pulse items flowing even when GitHub/Vercel crons skip a run.
        await syncManualRemindersToWppOutbox(row.owner_id).catch(() => {});
        await sweepApprovedPulse(row.owner_id).catch(() => {});
      }
    }

    // A live probe for /api/health. The worker's pull has no log of its own and the egress counter
    // records a fraction of them, so nothing could tell "every 15s" from "every 5min". One row per
    // pull, pruned to the hour. Never allowed to break the pull itself: a probe that throws would
    // take the replies down with it.
    await client.query('INSERT INTO gymos.whatsapp_pull_probe(at) VALUES (now())').catch(() => undefined);
    await client.query("DELETE FROM gymos.whatsapp_pull_probe WHERE at < now() - interval '1 hour'").catch(() => undefined);
    return reply({ sessionCommands, outboxJobs });
  } catch (error) {
    // A 503 must not swallow its own cause: on 2026-12-22 this branch answered three times in
    // 24 hours and left nothing behind, so the failure could not be diagnosed from any log.
    console.error('[whatsapp-worker-pull] failed:', error instanceof Error ? (error.stack ?? error.message) : error);
    // ROLLBACK can throw too - that is often why this branch was reached - and an unguarded throw
    // here would turn the 503 into a 500 and lose the line just written.
    await client.query('ROLLBACK').catch(() => {});
    return reply({ error: 'unavailable' }, 503);
  } finally {
    client.release();
  }
}
