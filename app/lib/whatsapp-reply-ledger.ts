/**
 * The cooldown ledger for automatic replies.
 *
 * A rule's cooldown is about that rule on that thread: the sales answer must not silence a support
 * question, and a reply the provider rejected must not buy an hour of silence. Both of those came
 * from stamping `whatsapp_inbox.last_auto_reply_at` at queue time and reading it as one gate for
 * every rule. This module keeps the truth in `gymos.whatsapp_auto_reply_sends` instead: one row per
 * queued reply, marked sent only when the provider accepted it.
 *
 * Every call is written so the caller can wrap it in a savepoint: a database without the migration
 * must not fail an inbound message or a worker report. Nothing here carries message content.
 */

/** The slice of a pooled client this module needs, so it is unit-testable without a pool. */
export type Queryable = { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };

/** The last successful send per rule on one thread. The cooldown gate. */
export const REPLY_LEDGER_LAST_SENT_SQL = `SELECT rule_id, max(sent_at) AS sent_at
   FROM gymos.whatsapp_auto_reply_sends
  WHERE owner_id = $1 AND branch = $2 AND inbox_id = $3 AND status = 'sent'
  GROUP BY rule_id`;

/** One ledger row per queued reply, before anything has been sent. */
export const REPLY_LEDGER_QUEUE_SQL = `INSERT INTO gymos.whatsapp_auto_reply_sends(owner_id, branch, outbox_id, inbox_id, rule_id, intent, status)
   VALUES($1, $2, $3, $4, $5, $6, 'pending')
   ON CONFLICT (owner_id, outbox_id) DO NOTHING`;

/** The provider's answer for one reply. Returns the thread it belongs to. */
export const REPLY_LEDGER_RESULT_SQL = `UPDATE gymos.whatsapp_auto_reply_sends
   SET status = $3,
       sent_at = CASE WHEN $3 = 'sent' THEN now() ELSE sent_at END,
       failed_at = CASE WHEN $3 = 'failed' THEN now() ELSE failed_at END,
       error_code = $4,
       updated_at = now()
 WHERE owner_id = $1 AND outbox_id = $2
 RETURNING inbox_id`;

/** When each rule last actually sent on this thread, keyed by rule id. Empty when none has. */
export async function lastSentByRuleForThread(
  client: Queryable,
  ownerId: string,
  branch: string,
  inboxId: string
): Promise<Record<string, string | null>> {
  const rows = (await client.query(REPLY_LEDGER_LAST_SENT_SQL, [ownerId, branch, inboxId])).rows as Array<{
    rule_id: string;
    sent_at: string | Date | null;
  }>;
  const out: Record<string, string | null> = {};
  for (const row of rows) out[row.rule_id] = row.sent_at ? new Date(row.sent_at).toISOString() : null;
  return out;
}

/** Record the reply a rule just queued, so its send can be stamped later. */
export async function recordReplyQueued(
  client: Queryable,
  params: { ownerId: string; branch: string; outboxId: string; inboxId: string; ruleId: string; intent: string | null }
): Promise<void> {
  await client.query(REPLY_LEDGER_QUEUE_SQL, [
    params.ownerId,
    params.branch,
    params.outboxId,
    params.inboxId,
    params.ruleId,
    params.intent,
  ]);
}

/**
 * Stamp the provider's answer onto the ledger row. `sent` starts the rule's cooldown; `failed`
 * leaves it untouched so the next message can still be answered. Returns the thread id, or null
 * when there is no ledger row (a reply queued before the migration, or a non-auto-reply send).
 */
export async function markReplyResult(
  client: Queryable,
  params: { ownerId: string; outboxId: string; status: 'sent' | 'failed' | 'cancelled'; errorCode?: string | null }
): Promise<string | null> {
  const rows = (await client.query(REPLY_LEDGER_RESULT_SQL, [
    params.ownerId,
    params.outboxId,
    params.status,
    params.errorCode ?? null,
  ])).rows as Array<{ inbox_id: string }>;
  return rows[0]?.inbox_id ?? null;
}
