/**
 * Durable record of a phone-login send attempt.
 *
 * The route writes this before it calls the auth provider and before it answers,
 * so a send is never silently lost: if the process that fired the provider call
 * is recycled, the row is still 'requested' and the WhatsApp cron re-fires it.
 *
 * The code never touches this table. The row holds the number because a re-fire
 * needs it, and a state the worker can act on: requested, delivered, failed.
 */
import { createHash } from 'node:crypto';

export type AttemptState = 'requested' | 'delivered' | 'failed';

export const STALE_AFTER_MS = 30 * 1000;
export const MAX_REFIRES = 2;

const hashOf = (phone: string) => createHash('sha256').update(phone).digest('hex');

export async function recordAttempt(phone: string, now = Date.now()): Promise<void> {
  const { getPool } = await import('./database.ts');
  await getPool().query(
    `INSERT INTO gymos.otp_attempts(phone_hash,phone,state,requested_at,updated_at)
     VALUES($1,$2,'requested',$3::timestamptz,$3::timestamptz)
     ON CONFLICT (phone_hash) DO UPDATE SET
       phone=excluded.phone, state='requested', requested_at=excluded.requested_at,
       updated_at=excluded.updated_at, refires=0`,
    [hashOf(phone), phone, new Date(now).toISOString()],
  );
}

export async function markAttempt(phone: string, state: AttemptState, now = Date.now()): Promise<void> {
  const { getPool } = await import('./database.ts');
  await getPool().query('UPDATE gymos.otp_attempts SET state=$2, updated_at=$3::timestamptz WHERE phone_hash=$1', [
    hashOf(phone),
    state,
    new Date(now).toISOString(),
  ]);
}

/** Attempts the request fired but never finished, old enough to be certainly dead. */
export async function staleAttempts(now = Date.now()): Promise<Array<{ phone: string; refires: number }>> {
  const { getPool } = await import('./database.ts');
  const result = await getPool().query(
    `SELECT phone, refires FROM gymos.otp_attempts
     WHERE state='requested' AND requested_at < $1::timestamptz AND refires < $2
     ORDER BY requested_at LIMIT 10`,
    [new Date(now - STALE_AFTER_MS).toISOString(), MAX_REFIRES],
  );
  return result.rows as Array<{ phone: string; refires: number }>;
}

export async function noteRefire(phone: string, now = Date.now()): Promise<void> {
  const { getPool } = await import('./database.ts');
  await getPool().query('UPDATE gymos.otp_attempts SET refires=refires+1, requested_at=$2::timestamptz, updated_at=$2::timestamptz WHERE phone_hash=$1', [
    hashOf(phone),
    new Date(now).toISOString(),
  ]);
}
