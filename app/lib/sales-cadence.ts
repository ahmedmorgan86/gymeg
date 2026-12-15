/**
 * The sales desk's decision, kept pure so every rule in docs/sales-desk-spec.md §5 is a unit test.
 *
 * The bound is a count of rows in gymos_sales.sales_sends, not a counter: a contact has at most
 * three positions (1 first message, 2 follow-up, 3 final), and this function can only ever ask for
 * position 2 or 3. The database refuses a fourth either way.
 */

export const SALES_TIMEZONE = 'Africa/Cairo';
export const SALES_WINDOW = { start: 10, end: 20 } as const; // Cairo hours, end exclusive
export const SALES_MIN_GAP_HOURS = 20;
export const SALES_MAX_POSITION = 3;

export type SalesContactState = 'active' | 'replied' | 'declined' | 'signed_up' | 'stopped';

export type SalesContact = {
  id: string;
  gymName: string;
  phone: string;
  state: SalesContactState;
  seededPositions: number;
};

export type SalesSend = {
  contactId: string;
  position: number;
  /** When the message actually went. Null while it is only committed or queued. */
  sentAt: string | null;
  /** When the row was written (enqueue) — the fallback clock for a queued message. */
  createdAt: string;
  outboxId?: string | null;
  /** The outbox row's own status when known: pending | sending | sent | failed | unknown | cancelled. */
  outboxStatus?: string | null;
};

export type SalesSettings = { enabled: boolean; dailyCap: number };

export type DueSend = {
  contactId: string;
  position: 2 | 3;
  kind: 'followup' | 'final';
  scheduledAt: string;
  text: string;
};

const HOUR = 3_600_000;

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: SALES_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: SALES_TIMEZONE, hour: '2-digit', hourCycle: 'h23' });
const partsFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: SALES_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

const asDate = (value: string | number | Date) => (value instanceof Date ? value : new Date(value));

/** The Cairo calendar day, e.g. 2026-12-15. Egypt has daylight saving, so this is computed, never stored. */
export function cairoDay(at: string | number | Date): string {
  return dayFormat.format(asDate(at));
}

/** The Cairo hour, 0-23. */
export function cairoHour(at: string | number | Date): number {
  return Number(hourFormat.format(asDate(at)));
}

function cairoParts(at: Date) {
  const parts = partsFormat.formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

/** The UTC instant for a Cairo wall-clock time. Two passes settle the offset on a DST boundary. */
export function cairoWallClock(year: number, month: number, day: number, hour: number): Date {
  let guess = Date.UTC(year, month - 1, day, hour, 0, 0);
  for (let i = 0; i < 2; i += 1) {
    const seen = cairoParts(new Date(guess));
    const target = Date.UTC(year, month - 1, day, hour, 0, 0);
    const actual = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute, seen.second);
    guess += target - actual;
  }
  return new Date(guess);
}

export function insideWindow(at: string | number | Date): boolean {
  const hour = cairoHour(at);
  return hour >= SALES_WINDOW.start && hour < SALES_WINDOW.end;
}

/** The next 10:00 Cairo at or after `at`. */
export function nextWindowStart(at: string | number | Date): Date {
  const when = asDate(at);
  if (insideWindow(when)) return when;
  const { year, month, day, hour } = cairoParts(when);
  if (hour < SALES_WINDOW.start) return cairoWallClock(year, month, day, SALES_WINDOW.start);
  const next = new Date(Date.UTC(year, month - 1, day, 12, 0, 0) + 24 * HOUR);
  const p = cairoParts(next);
  return cairoWallClock(p.year, p.month, p.day, SALES_WINDOW.start);
}

const FOLLOW_UP_TEXT = [
  'مساء الخير، فريق GymEG معاكم تاني. لو رسالتنا اللي فاتت عدّت من غير ما تاخد بالكم: GymEG برنامج إدارة النادي — اشتراكات، حضور، وحسابات الأعضاء، وشغال بالعربي. التجربة 30 يوم كاملة بدون كارت، والنادي بيعمل حسابه بنفسه في دقيقتين من هنا: https://gymeg.com/sign-in?register=1',
].join('\n');

const FINAL_TEXT = [
  'دي آخر رسالة مننا وهنبطل نزعجكم بعدها. لو حابين تشوفوا GymEG على ناديكم: التجربة 30 يوم بدون كارت من الرابط ده https://gymeg.com/sign-in?register=1 — ولو مش مناسب دلوقتي، ولا يهمكم، مش هنبعت تاني.',
].join('\n');

export function copyForPosition(position: number): { kind: 'followup' | 'final'; text: string } {
  return position >= SALES_MAX_POSITION ? { kind: 'final', text: FINAL_TEXT } : { kind: 'followup', text: FOLLOW_UP_TEXT };
}

/** The clock a send is measured from: when it went, else when it was committed. */
function sendClock(send: SalesSend): number {
  const raw = send.sentAt ?? send.createdAt;
  const at = asDate(raw).getTime();
  return Number.isFinite(at) ? at : 0;
}

/**
 * Which messages are due now. Pure: same inputs, same answer, no clock of its own.
 *
 * A contact is due when it is active, has fewer than three sends, has no send in the last 20 hours,
 * has not been messaged on this Cairo day, and the scope has room under the day's cap. The cap is
 * counted by the Cairo day a send is scheduled for, because a queued row has no sent_at yet.
 */
export function decideNextSends(input: {
  contacts: SalesContact[];
  sends: SalesSend[];
  settings: SalesSettings;
  now: string | number | Date;
  timeZone?: string;
}): DueSend[] {
  const { contacts, sends, settings } = input;
  const now = asDate(input.now);
  if (!settings.enabled) return [];
  const nowMs = now.getTime();
  const today = cairoDay(now);
  const scheduled = nextWindowStart(now);
  const scheduledIso = scheduled.toISOString();
  const scheduledDay = cairoDay(scheduled);

  const byContact = new Map<string, SalesSend[]>();
  for (const send of sends) {
    const list = byContact.get(send.contactId) ?? [];
    list.push(send);
    byContact.set(send.contactId, list);
  }

  // Room left under the day's cap: sends already scheduled for that Cairo day, plus anything that
  // went out today (a send whose scheduled_at we do not have still occupies today's allowance).
  const usedToday = sends.filter((s) => {
    const at = sendClock(s);
    return cairoDay(at) === scheduledDay;
  }).length;
  let room = Math.max(0, Math.floor(settings.dailyCap) - usedToday);
  if (room === 0) return [];

  const candidates: Array<{ contact: SalesContact; position: 2 | 3; lastAt: number }> = [];
  for (const contact of contacts) {
    if (contact.state !== 'active') continue;
    const own = (byContact.get(contact.id) ?? []).slice().sort((a, b) => a.position - b.position);
    if (own.length >= SALES_MAX_POSITION) continue;
    const last = own.length ? Math.max(...own.map(sendClock)) : 0;
    if (last && nowMs - last < SALES_MIN_GAP_HOURS * HOUR) continue;
    if (last && cairoDay(last) === today) continue;
    const position = (own.length + 1) as 2 | 3;
    candidates.push({ contact, position, lastAt: last });
  }

  candidates.sort((a, b) => a.lastAt - b.lastAt || a.contact.id.localeCompare(b.contact.id));

  const due: DueSend[] = [];
  const perContact = new Map<string, number>();
  for (const candidate of candidates) {
    if (room <= 0) break;
    const already = perContact.get(candidate.contact.id) ?? 0;
    if (already > 0) continue; // one message per contact per run
    const copy = copyForPosition(candidate.position);
    due.push({
      contactId: candidate.contact.id,
      position: candidate.position,
      kind: copy.kind,
      scheduledAt: scheduledIso,
      text: copy.text,
    });
    perContact.set(candidate.contact.id, already + 1);
    room -= 1;
  }
  return due;
}

/**
 * The seed assertion (spec §7.5): what the evidence says a contact already received must equal the
 * rows actually seeded. A mismatch means the bound is wider than it looks, so the desk refuses to
 * run rather than send a fourth message to somebody.
 */
export function seedMismatches(input: { contacts: SalesContact[]; sends: SalesSend[] }): string[] {
  const seeded = new Map<string, number>();
  for (const send of input.sends) {
    if (send.position >= 1) seeded.set(send.contactId, (seeded.get(send.contactId) ?? 0) + 1);
  }
  return input.contacts
    .filter((contact) => (seeded.get(contact.id) ?? 0) !== contact.seededPositions)
    .map((contact) => contact.id);
}
