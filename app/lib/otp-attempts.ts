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
/**
 * How long an attempt stays replayable.
 *
 * The re-fire exists for one failure: a send that was committed but whose provider call never
 * finished, so the person never got a code. Replaying it only helps while the code it produces
 * can still be used to sign in, and the project's code expiry is 10 minutes (docs/phone-otp.md,
 * one-time dashboard setup, step 3: "set the code expiry to 10 minutes"). Past that window a
 * re-fire cannot rescue the sign-in, so the attempt is dead: replaying it would only send a code
 * nobody asked for, minutes or hours later. The row is left untouched, never deleted.
 */
export const REPLAY_WINDOW_MS = 10 * 60 * 1000;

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

/**
 * Attempts the request fired but never finished: old enough to be certainly dead, and young enough
 * that the code a re-fire issues could still be used to sign in (REPLAY_WINDOW_MS).
 */
export async function staleAttempts(now = Date.now()): Promise<Array<{ phone: string; refires: number }>> {
  const { getPool } = await import('./database.ts');
  const result = await getPool().query(
    `SELECT phone, refires FROM gymos.otp_attempts
     WHERE state='requested' AND requested_at < $1::timestamptz AND refires < $2
       AND requested_at >= $3::timestamptz
     ORDER BY requested_at LIMIT 10`,
    [new Date(now - STALE_AFTER_MS).toISOString(), MAX_REFIRES, new Date(now - REPLAY_WINDOW_MS).toISOString()],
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

/**
 * Re-fire the sends that were committed but never finished. The logging lives here rather than in
 * the cron route: the route is the one place that holds the shared secret, and its source is kept
 * free of console calls so nothing printed there can ever carry it.
 */
export async function refireStaleAttempts(send: (phone: string) => Promise<{ error: unknown }>): Promise<number> {
  let refired = 0;
  try {
    for (const attempt of await staleAttempts()) {
      const result = await send(attempt.phone);
      await noteRefire(attempt.phone);
      const error = result?.error as { status?: number } | undefined;
      if (error) console.warn('[gymeg-otp] refire rejected', { refires: attempt.refires + 1, status: error.status ?? 0 });
      else refired++;
    }
  } catch (error) {
    console.warn('[gymeg-otp] refire pass failed', { error: String(error) });
  }
  return refired;
}
