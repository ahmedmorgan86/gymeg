/**
 * One place that reads a counter decision for the two assistant routes.
 *
 * A counter-store outage is not the member's daily cap: the cap is a real
 * limit they reached, an outage is our machinery being unavailable for a
 * moment. The auth routes already separate the two (quota.outage), and the
 * assistant must say the same thing instead of telling a member they are out
 * of questions for the day when they are not.
 */
import type { RateLimitDecision } from './auth-rate-limit';

export type QuotaOutcome =
  | { state: 'ok' }
  | { state: 'limit'; retryAfter: number }
  | { state: 'outage'; retryAfter: number };

export function quotaOutcome(decision: RateLimitDecision): QuotaOutcome {
  if (decision.allowed) return { state: 'ok' };
  const retryAfter = Math.max(1, decision.retryAfter ?? 60);
  return decision.outage ? { state: 'outage', retryAfter } : { state: 'limit', retryAfter };
}
