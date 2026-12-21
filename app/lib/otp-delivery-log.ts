/**
 * What the last login-code delivery for a phone actually did.
 *
 * Supabase calls our Send SMS hook and, when the hook refuses (the number has
 * no account, the club has no WhatsApp or SMS channel, the provider failed),
 * still answers the send call as if it worked. The sign-in screen then says a
 * code went out while nothing left the building, which is how a silent login
 * outage hides.
 *
 * The hook records its outcome here and the send route reads it back, so the
 * person is told the truth. One row per phone hash in the shared counter table
 * (gymos.auth_rate_limits), overwritten on every attempt and ignored once it is
 * older than OUTCOME_TTL_MS. The row's `hits` column carries the outcome:
 * 0 delivered, 1 unknownAccount, 2 noChannel, 3 failed.
 */
import { createHash } from 'node:crypto';

export type DeliveryOutcome = 'delivered' | 'unknownAccount' | 'noChannel' | 'failed';

export const OUTCOME_TTL_MS = 2 * 60 * 1000;

const CODES: Record<DeliveryOutcome, number> = { delivered: 0, unknownAccount: 1, noChannel: 2, failed: 3 };

/** Pure: the code written into the counter row back to an outcome. */
export function outcomeForCode(code: number): DeliveryOutcome | null {
  const found = (Object.keys(CODES) as DeliveryOutcome[]).find((key) => CODES[key] === code);
  return found ?? null;
}

/**
 * Pure: the body the public send endpoint answers with, for every outcome.
 *
 * It is deliberately the same object whether the number has no account, has an
 * account with no channel, had a failing provider, or got the code. Anything
 * that varies here turns the sign-in form into a way to ask whether a given
 * number is registered with a club, one number at a time. The reason stays in
 * our diagnostics and in the counter table, where a visitor cannot see it.
 */
export function publicSendResponse(_outcome: DeliveryOutcome | null): { ok: true } {
  return { ok: true };
}

/**
 * Every send answers after at least this long, measured from the start of the
 * request, so the clock carries no signal either.
 *
 * A floor was not enough. Live measurement on the deployed build: a registered
 * number made the auth provider call our hook and answered in 2.6s, an
 * unregistered one in 1.8s, so the timing still told a stranger whether a number
 * was registered. The whole answer is now padded to one total.
 */
export const SEND_REPLY_TOTAL_MS = 3000;

/**
 * Whether the club channel itself can send at all.
 *
 * `noChannel` says the number belongs to a club that has no WhatsApp and no SMS
 * connection: it is a fact about the club, not about the person asking, so it
 * can be said out loud without turning the form into a way to ask whether a
 * number is registered. `unknownAccount` and `failed` stay hidden for that
 * reason. The state is remembered for a few minutes so the next person is told
 * before they are promised anything.
 */
const CHANNEL_BLOCK_MS = 5 * 60 * 1000;
let channelBlockedUntil = 0;

export function recordChannelOutcome(outcome: DeliveryOutcome | null, now = Date.now()): void {
  if (outcome === 'noChannel') channelBlockedUntil = now + CHANNEL_BLOCK_MS;
  else if (outcome === 'delivered') channelBlockedUntil = 0;
}

export function channelBlocked(now = Date.now()): boolean {
  return channelBlockedUntil > now;
}

/** Test seam: forget the remembered channel state. */
export function resetChannelState(): void {
  channelBlockedUntil = 0;
}

const keyFor = (phone: string) => `otp:delivery:${createHash('sha256').update(phone).digest('hex')}`;

export async function recordDeliveryOutcome(phone: string, outcome: DeliveryOutcome, now = Date.now()): Promise<void> {
  const { getPool } = await import('./database.ts');
  await getPool().query(
    `INSERT INTO gymos.auth_rate_limits(key_hash,hits,reset_at) VALUES($1,$2,$3::timestamptz)
     ON CONFLICT (key_hash) DO UPDATE SET hits=excluded.hits, reset_at=excluded.reset_at`,
    [keyFor(phone), CODES[outcome], new Date(now + OUTCOME_TTL_MS).toISOString()],
  );
}

export async function lastDeliveryOutcome(phone: string, now = Date.now()): Promise<DeliveryOutcome | null> {
  const { getPool } = await import('./database.ts');
  const result = await getPool().query('SELECT hits, reset_at FROM gymos.auth_rate_limits WHERE key_hash=$1', [keyFor(phone)]);
  const row = result.rows[0] as { hits: number; reset_at: string } | undefined;
  if (!row) return null;
  if (Date.parse(row.reset_at) <= now) return null;
  return outcomeForCode(Number(row.hits));
}

/**
 * Wait briefly for the hook's outcome to land, because the hook is called by
 * the auth provider and may still be in flight when its send call returns.
 * A missing record is not a failure: it means we could not see the attempt.
 */
export async function waitForDeliveryOutcome(phone: string, timeoutMs = 2500): Promise<DeliveryOutcome | null> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const outcome = await lastDeliveryOutcome(phone);
      if (outcome) return outcome;
    } catch {
      return null;
    }
    if (Date.now() >= deadline) return null;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
