import type {GymState, Member} from './domain.ts';
import {membershipPeriod} from './membership-periods.ts';

/** «أثر التذكيرات» - the part that can be measured from the club's own state today.
 *
 * Ahmed approved the screen on 18 December (a reel he sent): the absence rate over the last 30
 * days against the 30 before it, plus what the WhatsApp reminders did. The reminder half needs a
 * stored reminder log (recipient, sent_at, status incl. read, reply) and a booking timestamp, and
 * neither exists in the state the dashboard reads - so this file measures absence only, and the
 * screen says so in one line instead of leaving a blank or printing a number it cannot compute.
 *
 * Definition, decided by the coordinator on 25 December: an absent member is an ACTIVE member
 * (subscription valid on the day) with ZERO visits in the window. The current number is the
 * headline; the window before it is the direction.
 */
export type AbsentMember = {id: string; name: string; phone: string; lastVisit: string | null; daysSince: number | null; member: Member};
export type ReminderImpact = {
  /** active members with no visit in the last 30 days */
  current: number;
  /** the same measure over the 30 days before those */
  previous: number;
  /** current - previous; negative is better (fewer absent members) */
  delta: number;
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  members: AbsentMember[];
};

const DAY = 86_400_000;
const shift = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);

/** A subscription is live on `day` when the day falls inside one of its periods, or - for rows that
 *  predate periods - when the expiry date has not passed. An archived member is not counted: the
 *  owner cannot call them. */
function active(m: Member, day: string): boolean {
  if (m.archived) return false;
  if (m.joined && m.joined > day) return false;
  const periods = m.membershipPeriods ?? [];
  if (periods.length > 0) return !!membershipPeriod(m, day);
  return typeof m.expires === 'string' && m.expires >= day;
}

export function reminderImpact(s: GymState, day: string, branch: string): ReminderImpact {
  const to = day;
  const from = shift(day, -29);
  const previousTo = shift(day, -30);
  const previousFrom = shift(day, -59);

  const lastVisit = new Map<string, string>();
  for (const v of s.visits ?? []) {
    if (v.branch !== branch) continue;
    if (v.day > to) continue;
    const known = lastVisit.get(v.member);
    if (!known || v.day > known) lastVisit.set(v.member, v.day);
  }
  const visitedIn = (member: string, start: string, end: string) =>
    (s.visits ?? []).some(v => v.branch === branch && v.member === member && v.day >= start && v.day <= end);

  const members: AbsentMember[] = [];
  let previous = 0;
  for (const m of s.members ?? []) {
    if (m.branch !== branch) continue;
    // A demo member is not a member the club can call: counting one here would put a sample name in
    // the absence list and inflate the figure the owner reads, on the same screen that says the
    // counts exclude demo records (25 December 2026).
    if (m.demo) continue;
    if (!active(m, to)) continue;
    if (visitedIn(m.id, from, to)) continue;
    // The same member counted in the window before: active then, and no visit in it either.
    if (active(m, previousTo) && !visitedIn(m.id, previousFrom, previousTo)) previous++;
    const last = lastVisit.get(m.id) ?? null;
    members.push({
      member: m,
      id: m.id,
      name: m.name,
      phone: m.phone,
      lastVisit: last,
      daysSince: last ? Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(last + 'T12:00:00Z')) / DAY) : null,
    });
  }
  members.sort((a, b) => {
    const da = a.daysSince ?? 9999, db = b.daysSince ?? 9999;
    if (da !== db) return db - da; // longest absent first
    return a.name.localeCompare(b.name, 'ar');
  });
  return {current: members.length, previous, delta: members.length - previous, from, to, previousFrom, previousTo, members};
}
