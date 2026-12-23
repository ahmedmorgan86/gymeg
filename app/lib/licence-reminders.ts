// Licence expiry reminders: the club owner hears 7, 3 and 1 day before the paid
// licence ends, with the transfer details they need to renew. Pure helpers here so
// the schedule and the wording can be checked without a database.
import {arabicCount, arabicForms} from './arabic-count.ts';
import {GRACE_DAYS, graceUntilFor} from './licensing.ts';
import {planArabicName} from './plan-label.ts';
export const REMINDER_STEPS = [7, 3, 1] as const;
export type ReminderStep = (typeof REMINDER_STEPS)[number];

/** Whole days from `today` (YYYY-MM-DD) to the licence end date, or null when unusable. */
export function daysUntil(endsAt: string | null, today: string): number | null {
  if (!endsAt) return null;
  const end = endsAt.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const endMs = Date.parse(`${end}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(endMs) || Number.isNaN(todayMs)) return null;
  return Math.round((endMs - todayMs) / 86400000);
}

/** The reminder step owed today, or null when no reminder is due. */
export function reminderStep(endsAt: string | null, today: string): ReminderStep | null {
  const days = daysUntil(endsAt, today);
  if (days === null) return null;
  return (REMINDER_STEPS as readonly number[]).includes(days) ? (days as ReminderStep) : null;
}

function arabicDays(step: ReminderStep) {
  return arabicCount(step, arabicForms.day);
}

/**
 * The warning the club reads on its own devices before the licence ends. It is written the
 * way the ended message is: a person's sentence, the date in Arabic rather than an ISO
 * string, and the transfer reference named, because that is the step a club forgets. It is
 * Arabic only - the club's screens are Arabic and a second English half is noise.
 */
export type PayRoutes = { instapay?: string; wallet?: string };

/** How to pay to renew, naming the transfer routes when the platform has set them. */
export function payLine(pay: PayRoutes = {}) {
  const routes = [
    pay.instapay ? `InstaPay: ${pay.instapay}` : '',
    pay.wallet ? `المحفظة: ${pay.wallet}` : '',
  ].filter(Boolean);
  return routes.length
    ? `للتجديد حوّل على ${routes.join(' أو ')}، وبعدها سجّل مرجع التحويل في صفحة اشتراك النادي.`
    : 'للتجديد افتح صفحة اشتراك النادي في حسابك، وسجّل مرجع التحويل بعد ما تحوّل.';
}

export function reminderText(step: ReminderStep, endsAt: string, pay: PayRoutes) {
  return [
    `اشتراك ناديك ينتهي بعد ${arabicDays(step)} — ${arabicDate(endsAt)}.`,
    payLine(pay),
    `بعد التاريخ ده بتبدأ فترة سماح ${arabicCount(GRACE_DAYS, arabicForms.day)} تقدر تشتغل فيها عادي، وبعدها الحساب بيتقفل لحد التجديد، وبياناتك كلها بتفضل محفوظة.`,
  ].join('\n');
}

/**
 * What the platform owner is told on the days a club's term is running out. One message per
 * run, not one per club: it names each club, the days left, the end date, and - the part the
 * claim table could never tell him - whether the club's own devices actually got the reminder.
 * A club listed as having reached no device is the case that used to end in silence.
 */
export function ownerReminderMessage(rows: { name: string; step: ReminderStep; endsAt: string; reached: number }[]) {
  const lines = [`تذكير اشتراكات النهاردة (${rows.length}):`];
  for (const row of rows) {
    const reach = row.reached > 0
      ? `وصل ${row.reached} جهاز في النادي`
      : 'ما وصلش أي جهاز في النادي';
    lines.push(`• ${oneLine(row.name)}: باقي ${arabicDays(row.step)}، ينتهي ${arabicDate(row.endsAt)} — ${reach}`);
  }
  return lines.join('\n');
}

/**
 * What the platform owner is told when a club's subscription actually ends. He reads it on
 * his phone, so it names the club, what ran out and the date it ran out on, and says where
 * to reactivate. Kept here so the wording is checked without a database or a bot token.
 */
export const ENDED_ALERT_EVENT = 'اشتراك نادي انتهى';

const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

/** 2026-12-16 → "16 ديسمبر 2026". English digits, Arabic month, the way he writes dates. */
export function arabicDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return String(iso ?? '');
  const month = AR_MONTHS[Number(m[2]) - 1] ?? m[2];
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/** A club name is tenant-controlled text; newlines in it would forge extra lines in the owner's Telegram message. */
export function oneLine(value: string) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** The calendar date in Cairo for a timestamp: a lock at 22:30 UTC is already tomorrow in Egypt. */
export function arabicCairoDate(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return arabicDate(iso);
  const day = new Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit'}).format(at);
  return arabicDate(day);
}

/** What ran out, in his words: the trial by name, otherwise the plan's own name. */
export function planLabel(mode: string, planName?: string | null) {
  const named = String(planName ?? '').trim();
  // The catalogue stores the Latin name; this message is Arabic, so a published plan is named the way
  // the Arabic pricing page names it (23 December 2026).
  if (named) return planArabicName(undefined, named);
  if (mode === 'trial') return 'تجربة مجانية';
  if (mode === 'annual') return 'اشتراك سنوي';
  if (mode === 'monthly') return 'اشتراك شهري';
  return mode;
}

/**
 * The message Ahmed reads on his phone when a club's subscription ends. His wording,
 * verbatim: the club, the plan, the date in Arabic, the lock, and the three taps that
 * renew it. No keys, no paths as values, nothing a person has to decode.
 */
export function endedOwnerMessage(club: string, plan: string, endsAt: string) {
  return [
    'GymEG — اشتراك نادي انتهى',
    `النادي: ${oneLine(club)}`,
    `الباقة: ${oneLine(plan)}`,
    `انتهى في: ${arabicDate(endsAt)}`,
    'الحساب مقفول، والنادي مش هيقدر يدخل لحد التجديد.',
    'للتجديد: لوحة المنصة ← الأندية ← تجديد الاشتراك',
  ].join('\n');
}

/**
 * The same news to the club itself. It never mentions the platform panel - that is his
 * screen, not theirs - and it names the club's own subscription page and the review step,
 * because a transfer that is never reviewed is the thing a club gets wrong.
 */
export function endedClubMessage(club: string, plan: string, endsAt: string) {
  return [
    'GymEG — اشتراك ناديك انتهى',
    `النادي: ${oneLine(club)}`,
    `الباقة: ${oneLine(plan)}`,
    `انتهى في: ${arabicDate(endsAt)}`,
    'الحساب مقفول، وبياناتك كلها محفوظة زي ما هي.',
    'للتجديد: صفحة الاشتراك في حساب النادي، وبعد التحويل بيتفعّل بعد المراجعة.',
  ].join('\n');
}

/**
 * Which ended-subscription alert is owed right now. The term ending is not the lock:
 * since the 3-day grace landed (20 Dec 2026) the club keeps working after ends_at, so
 * the "account locked" alert sent on expiry day was simply untrue. During grace the
 * alert says grace started and how long is left; the locked alert is owed only once
 * grace is over - or immediately for a cancelled licence, which gets no grace.
 * Returns null while the term is still running.
 */
export type EndedAlertKind = 'grace' | 'locked';

export function endedAlertKind(
  licence: { ends_at: string; grace_until?: string | null; cancelled_at?: string | null },
  nowMs: number,
): EndedAlertKind | null {
  const end = Date.parse(licence.ends_at);
  if (!Number.isFinite(end) || end > nowMs) return null;
  if (licence.cancelled_at) return 'locked';
  const stored = licence.grace_until ? Date.parse(licence.grace_until) : NaN;
  // Licences granted before grace existed may have no stored value; derive it the
  // same way licensing.ts does so the alert and the lock agree on the day.
  const graceUntil = Number.isFinite(stored) ? stored : Date.parse(graceUntilFor(licence.ends_at) ?? '');
  return Number.isFinite(graceUntil) && graceUntil > nowMs ? 'grace' : 'locked';
}

/** Whole grace days left, rounded up so the last day reads "يوم واحد". */
export function graceDaysLeftAt(graceUntil: string, nowMs: number): number {
  const until = Date.parse(graceUntil);
  if (!Number.isFinite(until)) return 0;
  return Math.max(0, Math.ceil((until - nowMs) / 86400000));
}

/** The grace window's end for display: the stored value, or ends_at + grace days. */
export function graceUntilOf(licence: { ends_at: string; grace_until?: string | null }): string {
  return licence.grace_until ?? graceUntilFor(licence.ends_at) ?? licence.ends_at;
}

/**
 * What the platform owner is told when a term ends and grace starts. It must never say
 * the account is locked - the club is still working - and it names the day the lock
 * actually lands so he knows the real deadline.
 */
export function graceOwnerMessage(club: string, plan: string, endsAt: string, graceUntil: string, nowMs: number) {
  return [
    'GymEG — اشتراك نادي انتهى وبدأت فترة السماح',
    `النادي: ${oneLine(club)}`,
    `الباقة: ${oneLine(plan)}`,
    `انتهى في: ${arabicDate(endsAt)}`,
    `النادي لسه شغال خلال فترة السماح، فاضل ${arabicCount(graceDaysLeftAt(graceUntil, nowMs), arabicForms.day)}، والحساب بيتقفل في ${arabicCairoDate(graceUntil)} لو ما جددش.`,
    'للتجديد: لوحة المنصة ← الأندية ← تجديد الاشتراك',
  ].join('\n');
}

/** The same news to the club: still open, days left, the real lock date, how to renew. */
export function graceClubMessage(club: string, plan: string, endsAt: string, graceUntil: string, nowMs: number, pay: PayRoutes = {}) {
  return [
    'GymEG — اشتراك ناديك انتهى وبدأت فترة السماح',
    `النادي: ${oneLine(club)}`,
    `الباقة: ${oneLine(plan)}`,
    `انتهى في: ${arabicDate(endsAt)}`,
    `حسابك لسه شغال، فاضل ${arabicCount(graceDaysLeftAt(graceUntil, nowMs), arabicForms.day)} من فترة السماح، والحساب بيتقفل في ${arabicCairoDate(graceUntil)} لو ما جددتش. بياناتك كلها محفوظة زي ما هي.`,
    payLine(pay),
  ].join('\n');
}
