/**
 * Where a login code is actually sent.
 *
 * Order per club: the club's own WhatsApp connection first (free, instant,
 * delivered by the worker that already runs for member messaging), then the
 * club's own SMS gateway. We never hold a paid SMS account of our own, so an
 * unconfigured club gets no channel instead of a bill.
 */
import { createHash } from 'node:crypto';
import { getPool } from './database.ts';
import { wakeWppWorker } from './wppconnect.ts';
import { resolveSmsConnection } from './sms-settings-store.ts';
import { submitSms } from './sms-provider.ts';
import { otpMessage } from './phone-otp.ts';

export type OtpDelivery =
  | { ok: true; channel: 'whatsapp' | 'sms'; club: string }
  | { ok: false; reason: 'unknownAccount' | 'noChannel' | 'failed' };

type Membership = { tenant_id: string; role: string };

/** Club branches for one owner, from the stored workspace state. */
async function branchesFor(client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }, owner: string): Promise<string[]> {
  try {
    const row = (await client.query('SELECT payload FROM gymos.gym_states WHERE user_id=$1', [owner])).rows[0] as { payload?: string } | undefined;
    if (!row?.payload) return [];
    const state = JSON.parse(row.payload) as { branches?: Array<{ id?: unknown }> };
    return (state.branches ?? []).map((b) => b?.id).filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export async function deliverOtp(params: {
  userId: string;
  phone: string;
  code: string;
  lang?: 'ar' | 'en';
}): Promise<OtpDelivery> {
  const client = await getPool().connect();
  try {
    // RLS is forced on these tables: every read needs the actor (and, per club,
    // the tenant) inside the same transaction, and set_config(..., true) only
    // lasts for one transaction.
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.actor',$1,true)", [params.userId]);
    const memberships = (
      await client.query('SELECT tenant_id,role FROM gymos.tenant_memberships WHERE user_id=$1 AND NOT revoked ORDER BY tenant_id', [params.userId])
    ).rows as Membership[];
    if (!memberships.length) {
      // End the transaction before leaving: release() alone would hand the pool a
      // connection still inside BEGIN, with app.actor set for the next caller.
      await client.query('ROLLBACK');
      return { ok: false, reason: 'unknownAccount' };
    }

    const text = otpMessage(params.code, params.lang ?? 'ar');
    let sawClub = false;

    for (const membership of memberships) {
      await client.query("SELECT set_config('app.tenant',$1,true)", [membership.tenant_id]);
      const tenant = (
        await client.query('SELECT storage_key FROM gymos.tenants WHERE id=$1', [membership.tenant_id])
      ).rows[0] as { storage_key?: string } | undefined;
      const owner = tenant?.storage_key;
      if (!owner) continue;
      sawClub = true;
      await client.query("SELECT set_config('app.gym_owner',$1,true)", [owner]);

      // 1. WhatsApp through the club's own connected session.
      const connection = (
        await client.query(
          "SELECT branch,session_id FROM gymos.whatsapp_provider_connections WHERE owner_id=$1 AND provider='wppconnect' AND status='CONNECTED' ORDER BY updated_at DESC LIMIT 1",
          [owner]
        )
      ).rows[0] as { branch?: string; session_id?: string } | undefined;
      if (connection?.session_id && connection.branch) {
        const id = createHash('sha256').update(['auth-otp', params.userId, params.phone, String(Date.now())].join('|')).digest('hex');
        const inserted = await client.query(
          `INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,provider,session_id,message_type,payload)
           VALUES($1,$2,$3,$4,'auth-otp',$5,'pending','wppconnect',$6,'auth_otp',$7) ON CONFLICT DO NOTHING RETURNING id`,
          [owner, id, connection.branch, params.userId, id, connection.session_id, JSON.stringify({ to: params.phone, text })]
        );
        if (inserted.rows.length) {
          await client.query('COMMIT');
          wakeWppWorker('authOtp');
          return { ok: true, channel: 'whatsapp', club: owner };
        }
      }

      // 2. The club's own SMS gateway, branch by branch.
      for (const branch of await branchesFor(client, owner)) {
        try {
          const config = await resolveSmsConnection(owner, branch, process.env.GYMOS_SMS_CONNECTIONS ?? '[]');
          await submitSms(config, params.phone, text);
          await client.query('COMMIT');
          return { ok: true, channel: 'sms', club: owner };
        } catch {
          /* try the next branch or channel */
        }
      }
    }

    await client.query('COMMIT');
    return { ok: false, reason: sawClub ? 'noChannel' : 'unknownAccount' };
  } catch {
    try { await client.query('ROLLBACK'); } catch { /* connection already gone */ }
    return { ok: false, reason: 'failed' };
  } finally {
    client.release();
  }
}
