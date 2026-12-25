import type { WhatsAppBridge } from './whatsapp-bridge';

type Queryable = { query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

/**
 * The bridge that owns a club's number, read from the connection the club is linked on.
 *
 * Which bridge carries a message is a property of the club, not of the deployment: the connection
 * row already says `wppconnect` or `waha`, and it is written when the number is linked. Reading it
 * here is what lets one club move to WAHA while every other club keeps sending exactly as it does
 * today - the environment variable is only a fallback for a club with no connection at all.
 *
 * Anything unexpected answers `wppconnect`: no row, an unknown value, a database that cannot
 * answer. That is the bridge every club is on today, so a failure here can only leave a message
 * on the sender it already had, never move it to one that is not running.
 */
export async function outboxProvider(c: Queryable, owner: string, branch: string): Promise<WhatsAppBridge> {
  try {
    const row = (
      await c.query('SELECT provider FROM gymos.whatsapp_provider_connections WHERE owner_id = $1 AND branch = $2', [owner, branch])
    ).rows[0];
    return row?.provider === 'waha' ? 'waha' : 'wppconnect';
  } catch {
    return 'wppconnect';
  }
}
