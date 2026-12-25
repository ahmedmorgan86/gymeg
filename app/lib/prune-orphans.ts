/**
 * Rows that point at a member who is gone are dropped on the next write, with one log line each.
 *
 * 25 December 2026: deleting one member left seven community messages behind, `validateCommunity`
 * threw on them, and every write in that club answered 500 - 117 of them in twenty minutes. The
 * community was the case that surfaced it; the same shape exists in every collection that stores a
 * member id, and each one throws the same way once its member is gone. Members are removed by
 * demo.clear, by imports, by restores and by cleanup scripts that write storage directly, so no
 * single delete path can be trusted to clean up.
 *
 * The rule is the one Ahmed asked for: a dangling reference is skipped with a warning, never a
 * 500 for the whole operation. Nothing here changes what a working club sees - a row is only
 * dropped when the member it names is already absent.
 */
import type {GymState} from './domain';

type Counts = Record<string, number>;

/** One entry per collection: the rows, and the field that names the member. */
const prune = (rows: unknown[] | undefined, key: string, present: Set<string>, counts: Counts, label: string) => {
  if (!Array.isArray(rows) || !rows.length) return rows;
  const kept = rows.filter((row) => {
    const value = (row as Record<string, unknown> | null)?.[key];
    // A row with no member (a shop sale to a walk-in) is not an orphan.
    return typeof value !== 'string' || !value || present.has(value);
  });
  const dropped = rows.length - kept.length;
  if (dropped > 0) {
    counts[label] = (counts[label] ?? 0) + dropped;
    console.warn(`[prune-orphans] ${label}: ${dropped} row(s) named a member who is gone`);
  }
  return kept;
};

export function pruneOrphanRecords(s: GymState): Counts {
  const counts: Counts = {};
  if (!Array.isArray(s?.members)) return counts;
  const present = new Set(s.members.map((m) => m.id));

  if (s.visits) s.visits = prune(s.visits, 'member', present, counts, 'visits') as GymState['visits'];
  if (s.payments) s.payments = prune(s.payments, 'member', present, counts, 'payments') as GymState['payments'];
  if (s.pulse) s.pulse = prune(s.pulse, 'member', present, counts, 'pulse') as GymState['pulse'];
  if (s.invoices) s.invoices = prune(s.invoices, 'member', present, counts, 'invoices') as GymState['invoices'];
  if (s.followUps) s.followUps = prune(s.followUps, 'member', present, counts, 'followUps') as GymState['followUps'];
  if (s.guests) s.guests = prune(s.guests, 'member', present, counts, 'guests') as GymState['guests'];
  if (s.coaching) s.coaching = prune(s.coaching, 'member', present, counts, 'coaching') as GymState['coaching'];
  if (s.trainingAssignments) s.trainingAssignments = prune(s.trainingAssignments, 'member', present, counts, 'trainingAssignments') as GymState['trainingAssignments'];
  if (s.community) s.community = {...s.community, messages: prune(s.community.messages, 'member', present, counts, 'community.messages') as NonNullable<GymState['community']>['messages']};

  // Nested: a class charge and a competition result each name a member, and a class keeps its
  // roster and waitlist as plain ids.
  for (const c of s.classes ?? []) {
    if (Array.isArray(c.charges)) c.charges = prune(c.charges, 'member', present, counts, 'class.charges') as typeof c.charges;
    if (Array.isArray(c.members)) c.members = c.members.filter((id) => present.has(id));
    if (Array.isArray(c.waitlist)) c.waitlist = c.waitlist.filter((id) => present.has(id));
  }
  if (s.competitions) {
    s.competitions = {...s.competitions, results: prune(s.competitions.results, 'member', present, counts, 'competitions.results') as typeof s.competitions.results};
  }
  if (s.engagement) {
    s.engagement = {
      ...s.engagement,
      consents: prune(s.engagement.consents, 'member', present, counts, 'engagement.consents') as typeof s.engagement.consents,
      sms: prune(s.engagement.sms, 'member', present, counts, 'engagement.sms') as typeof s.engagement.sms,
    };
  }
  return counts;
}
