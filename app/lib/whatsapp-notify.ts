/**
 * Staff alert for an inbound WhatsApp message that needs a person.
 *
 * The inbox only has an unread counter, so a message the router hands to a person is invisible
 * until somebody opens the panel. This module is the smallest thing that fixes that:
 *
 * - one alert per thread per ten-minute window, so a burst is one alert and not thirty;
 * - only for a message that was handed to a person (a rule that answered needs no alert);
 * - generic text, no message content and no phone number, matching the rule already set for the
 *   support app;
 * - free: the same web push / FCM paths the app already uses, drained right after the webhook
 *   commits and again by the cron that already runs, for anything a crash left behind.
 */

import { randomUUID } from 'node:crypto';

/**
 * The pool and the push sender are loaded on use, not at import: this module is unit-tested
 * outside the bundler, and the database layer reaches `next/server` through `require`.
 */
async function withScope<T>(owner: string, work: (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<T>): Promise<T> {
  const { withScope: scope } = await import('./database');
  return scope(owner, work as never);
}

async function pushToStaff(ownerId: string, branch: string, tag: string, title: string, body: string): Promise<{ configured?: boolean }> {
  const { sendCommunityPush } = await import('./web-push');
  return sendCommunityPush(ownerId, branch, 'staff', null, '/clubs', tag, { title, body });
}

/** The alert window. One alert per thread per window. */
export const NOTIFY_WINDOW_MINUTES = 10;
/** How many times a row may be attempted before it is left alone. */
const MAX_ATTEMPTS = 3;
/** Rows older than this are not worth waking anyone for. */
const MAX_AGE_MINUTES = 60;

/** The ten-minute bucket a moment falls in. Pure, so the dedupe rule is testable. */
export function notificationWindow(nowMs: number, windowMinutes = NOTIFY_WINDOW_MINUTES): Date {
  const size = Math.max(1, windowMinutes) * 60 * 1000;
  return new Date(Math.floor(nowMs / size) * size);
}

export const QUEUE_NOTIFICATION_SQL = `INSERT INTO gymos.whatsapp_staff_notifications(owner_id, id, branch, inbox_id, window_start)
   VALUES($1, $2, $3, $4, $5)
   ON CONFLICT (owner_id, inbox_id, window_start) DO NOTHING`;

/**
 * Queue one alert for this thread and window. Called inside the webhook's transaction: if the
 * inbound does not commit, no alert exists. Returns whether a row was actually written.
 */
export async function queueStaffNotification(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rowCount: number | null }> },
  params: { ownerId: string; branch: string; inboxId: string; nowMs?: number }
): Promise<boolean> {
  const windowStart = notificationWindow(params.nowMs ?? Date.now());
  const result = await client.query(QUEUE_NOTIFICATION_SQL, [
    params.ownerId,
    randomUUID(),
    params.branch,
    params.inboxId,
    windowStart.toISOString(),
  ]);
  return (result.rowCount ?? 0) > 0;
}

/**
 * Clubs with an alert that was queued but never sent — the cron's list. Scoped to the worker so
 * one club's rows are visible without opening every tenant.
 */
export async function ownersWithPendingNotifications(limit = 20): Promise<string[]> {
  const database = (await import('./database')) as unknown as {
    getPool: () => { connect: () => Promise<{ query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<{ owner_id: string }> }>; release: () => void }> };
  };
  const client = await database.getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.messaging_worker','1',true)");
    const rows = (await client.query(
      `SELECT owner_id FROM gymos.whatsapp_staff_notifications
        WHERE sent_at IS NULL AND attempts < $2 AND created_at > now() - ($3 || ' minutes')::interval
        GROUP BY owner_id LIMIT $1`,
      [Math.min(100, Math.max(1, limit)), MAX_ATTEMPTS, String(MAX_AGE_MINUTES)]
    )).rows;
    await client.query('COMMIT');
    return rows.map((row) => row.owner_id);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** The alert text. Deliberately says nothing about the message or the sender. */
export function staffAlertText(clubName: string): { title: string; body: string } {
  return {
    title: clubName || 'GymEG',
    body: 'رسالة واتساب جديدة محتاجة حد يرد / A WhatsApp message is waiting for a reply',
  };
}

/**
 * Send what is queued for one club. Each row is claimed before it is sent, so two drains cannot
 * both deliver it. A failure is recorded and retried on a later drain, up to MAX_ATTEMPTS.
 */
export async function drainStaffNotifications(
  ownerId: string,
  options: { nowMs?: number; limit?: number } = {}
): Promise<{ sent: number; failed: number; claimed: number }> {
  const nowMs = options.nowMs ?? Date.now();
  const limit = Math.min(50, Math.max(1, options.limit ?? 20));
  const rows = await withScope(ownerId, async (client) => {
    const claimed = await client.query(
      `UPDATE gymos.whatsapp_staff_notifications n
          SET claimed_at = now(), attempts = n.attempts + 1
        WHERE n.owner_id = $1
          AND n.id IN (
            SELECT c.id FROM gymos.whatsapp_staff_notifications c
             WHERE c.owner_id = $1
               AND c.sent_at IS NULL
               AND (c.claimed_at IS NULL OR c.claimed_at < now() - interval '2 minutes')
               AND c.attempts < $2
               AND c.created_at > now() - ($3 || ' minutes')::interval
             ORDER BY c.created_at
             FOR UPDATE SKIP LOCKED
             LIMIT $4
          )
        RETURNING n.id, n.branch, n.inbox_id, n.window_start`,
      [ownerId, MAX_ATTEMPTS, String(MAX_AGE_MINUTES), limit]
    );
    return claimed.rows as Array<{ id: string; branch: string; inbox_id: string; window_start: string | Date }>;
  });
  if (!rows.length) return { sent: 0, failed: 0, claimed: 0 };

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      const windowKey = new Date(row.window_start).toISOString().slice(0, 16);
      const { title, body } = staffAlertText('GymEG');
      const result = await pushToStaff(ownerId, row.branch, `whatsapp-${row.inbox_id}-${windowKey}`, title, body);
      if (result.configured === false) {
        // No push is configured for this club: the alert cannot be delivered anywhere, and
        // retrying forever would be noise. Mark it done and leave the unread counter to do its job.
        await withScope(ownerId, (client) =>
          client.query('UPDATE gymos.whatsapp_staff_notifications SET sent_at = now(), last_error = $3 WHERE owner_id = $1 AND id = $2', [ownerId, row.id, 'push_not_configured'])
        );
        continue;
      }
      await withScope(ownerId, (client) =>
        client.query('UPDATE gymos.whatsapp_staff_notifications SET sent_at = now(), last_error = NULL WHERE owner_id = $1 AND id = $2', [ownerId, row.id])
      );
      sent += 1;
    } catch {
      failed += 1;
      await withScope(ownerId, (client) =>
        client.query(
          'UPDATE gymos.whatsapp_staff_notifications SET claimed_at = NULL, last_error = $3 WHERE owner_id = $1 AND id = $2',
          [ownerId, row.id, 'push_failed']
        )
      ).catch(() => undefined);
    }
  }
  return { sent, failed, claimed: rows.length };
}
