import type {Visit} from './domain';

/**
 * Which time stands after a kept scan meets a visit already recorded for that day.
 *
 * The domain decides it and records it as a club event; this reads the decision back out of the
 * packet the replay returned, so the pending row can keep the item and show the standing time
 * instead of deleting it and leaving a transient toast as the only trace.
 */
export type TimeDispute = { queuedAt: string; standingAt: string; offsetMs?: number };

export function disputedTime(
  state: { visits?: Visit[] } | null | undefined,
  operation: { branch?: unknown; at?: unknown; member?: unknown } | null | undefined,
): TimeDispute | null {
  const at = typeof operation?.at === 'string' ? operation.at : '';
  const branch = typeof operation?.branch === 'string' ? operation.branch : '';
  const member = typeof operation?.member === 'string' ? operation.member : '';
  if (!at || !branch) return null;
  for (const visit of state?.visits ?? []) {
    if (!visit || visit.branch !== branch) continue;
    if (member && visit.member !== member) continue;
    const disputed = visit.timeDisputed;
    if (disputed && disputed.queuedAt === at) return disputed;
  }
  return null;
}
