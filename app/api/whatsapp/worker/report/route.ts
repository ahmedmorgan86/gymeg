import { randomUUID } from 'node:crypto';
import { getPool } from '../../../../lib/database';
import { reply } from '../../../../lib/server-workspace';
import { verifyWorkerRequest, WPP_SESSION_STATES } from '../../../../lib/wppconnect';
import { markReplyResult } from '../../../../lib/whatsapp-reply-ledger';
import { sessionStateChanged, type SessionSnapshot } from '../../../../lib/whatsapp-session-audit';
import { clubDay } from '../../../../lib/club-day';

/**
 * Always-On Worker Report endpoint:
 * Updates session QR/status or outbox delivery result (sent / failed / unknown).
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyWorkerRequest(request, raw)) {
    return reply({ error: 'forbidden' }, 403);
  }

  let changed: boolean | undefined;
  try {
    const body = JSON.parse(raw) as Record<string, unknown>;
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.messaging_worker','1',true)");

      if (body.kind === 'session') {
        const ownerId = String(body.ownerId ?? '');
        const branch = String(body.branch ?? '');
        const sessionId = String(body.sessionId ?? '');
        const status = String(body.status ?? 'FAILED');
        if (!ownerId || !branch || !WPP_SESSION_STATES.includes(status as (typeof WPP_SESSION_STATES)[number])) {
          await client.query('ROLLBACK');
          return reply({ error: 'invalid' }, 400);
        }

        const qrDataUrl = typeof body.qrDataUrl === 'string' && body.qrDataUrl.startsWith('data:image/') ? body.qrDataUrl : null;
        const connectedPhone = typeof body.connectedPhone === 'string' ? body.connectedPhone.slice(0, 40) : null;
        const lastError = typeof body.error === 'string' ? body.error.slice(0, 200) : null;

        const previous = (
          await client.query(
            `SELECT status, last_error, connected_phone, qr_data_url
             FROM gymos.whatsapp_provider_connections
             WHERE owner_id = $1 AND branch = $2 AND session_id = $3
             FOR UPDATE`,
            [ownerId, branch, sessionId]
          )
        ).rows[0] as SessionSnapshot | undefined;

        const updated = (
          await client.query(
            `UPDATE gymos.whatsapp_provider_connections
             SET status = $4,
                 desired_action = CASE WHEN $4 IN ('CONNECTED', 'DISCONNECTED', 'FAILED') THEN 'none' ELSE desired_action END,
                 qr_data_url = CASE WHEN $4 = 'WAITING_FOR_QR' THEN COALESCE($5, qr_data_url) ELSE NULL END,
                 qr_expires_at = CASE WHEN $4 = 'WAITING_FOR_QR' THEN now() + interval '90 seconds' ELSE NULL END,
                 pairing_code = CASE WHEN $4 IN ('CONNECTED', 'DISCONNECTED', 'FAILED') THEN NULL ELSE pairing_code END,
                 pairing_phone = CASE WHEN $4 = 'CONNECTED' THEN NULL ELSE pairing_phone END,
                 connected_phone = COALESCE($6, CASE WHEN $4 = 'DISCONNECTED' THEN NULL ELSE connected_phone END),
                 last_connected_at = CASE WHEN $4 = 'CONNECTED' THEN now() ELSE last_connected_at END,
                 last_error = COALESCE($7, CASE WHEN $4 = 'CONNECTED' THEN NULL ELSE last_error END),
                 updated_at = now()
             WHERE owner_id = $1 AND branch = $2 AND session_id = $3
             RETURNING status, last_error, connected_phone, qr_data_url`,
            [ownerId, branch, sessionId, status, qrDataUrl, connectedPhone, lastError]
          )
        ).rows[0] as SessionSnapshot | undefined;

        if (!updated) {
          await client.query('COMMIT');
          return reply({ ok: true, changed: false, ignored: true });
        }

        // The worker re-checks a session every few seconds. Only a real state
        // change belongs in the audit log; an unchanged report still refreshes
        // the row so the pull endpoint does not queue the same check again.
        changed = sessionStateChanged(previous, updated);
        if (changed) {
          await client.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [ownerId, randomUUID(), branch, 'wpp-worker', `session.${status.toLowerCase()}`, lastError ?? connectedPhone ?? '']
          );
        }
      } else if (body.kind === 'outbox') {
        const ownerId = String(body.ownerId ?? '');
        const jobId = String(body.jobId ?? '');
        const status = body.status === 'sent' || body.status === 'failed' ? body.status : 'unknown';
        const providerMessageId = typeof body.providerMessageId === 'string' ? body.providerMessageId.slice(0, 200) : null;
        const errorCode = typeof body.errorCode === 'string' ? body.errorCode.slice(0, 80) : null;

        const out = await client.query(
          `UPDATE gymos.whatsapp_outbox
           SET status = $3,
               provider_id = COALESCE($4, provider_id),
               error = $5,
               error_code = $5,
               sent_at = CASE WHEN $3 = 'sent' THEN now() ELSE sent_at END,
               updated_at = now()
           WHERE owner_id = $1 AND id = $2
           RETURNING branch, message_type`,
          [ownerId, jobId, status, providerMessageId, errorCode]
        );

        // An automatic reply's cooldown starts here, on the provider's answer, never at queue time:
        // a reply that failed must leave the thread free to be answered on the next message. The
        // ledger write is best-effort under a savepoint, because a worker report that fails makes
        // the worker retry a send that already happened.
        const sent = out.rows[0] as { branch?: string; message_type?: string } | undefined;
        if (sent?.message_type === 'auto_reply' && status !== 'unknown') {
          await client.query('SAVEPOINT reply_ledger');
          try {
            const inboxId = await markReplyResult(client, {
              ownerId,
              outboxId: jobId,
              status: status === 'sent' ? 'sent' : 'failed',
              errorCode,
            });
            if (status === 'sent' && inboxId) {
              await client.query('UPDATE gymos.whatsapp_inbox SET last_auto_reply_at = now() WHERE owner_id = $1 AND id = $2', [
                ownerId,
                inboxId,
              ]);
            }
            await client.query('RELEASE SAVEPOINT reply_ledger');
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT reply_ledger');
            console.warn('[whatsapp-reply-ledger] send result not recorded (migration 20261215180000 applied?)');
          }
        }

        if (status === 'sent' && sent?.branch) {
          const today = clubDay();
          await client.query(
            `UPDATE gymos.whatsapp_provider_connections
             SET sent_today = CASE WHEN sent_day = $3 THEN sent_today + 1 ELSE 1 END,
                 sent_day = $3,
                 updated_at = now()
             WHERE owner_id = $1 AND branch = $2`,
            [ownerId, sent.branch, today]
          );
        }
      }

      await client.query('COMMIT');
      return reply({ ok: true, changed: typeof changed === 'boolean' ? changed : undefined });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}
