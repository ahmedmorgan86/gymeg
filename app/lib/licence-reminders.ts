// Licence expiry reminders: the club owner hears 7, 3 and 1 day before the paid
// licence ends, with the transfer details they need to renew. Pure helpers here so
// the schedule and the wording can be checked without a database.
import {arabicCount, arabicForms} from './arabic-count.ts';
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
 * One short bilingual reminder. It names the end date and both transfer routes,
 * and asks for the transfer reference, which is the step the owner forgets.
 */
export function reminderText(step: ReminderStep, endsAt: string, pay: { instapay?: string; wallet?: string }) {
  const date = endsAt.slice(0, 10);
  const arPay = [
    pay.instapay ? `InstaPay: ${pay.instapay}` : '',
    pay.wallet ? `المحفظة: ${pay.wallet}` : '',
  ].filter(Boolean).join(' أو ');
  const enPay = [
    pay.instapay ? `InstaPay ${pay.instapay}` : '',
    pay.wallet ? `wallet ${pay.wallet}` : '',
  ].filter(Boolean).join(' or ');
  return [
    `اشتراك ناديك ينتهي بعد ${arabicDays(step)} (${date}).`,
    `للتجديد حوّل على ${arPay} ثم أدخل مرجع التحويل في صفحة التجديد.`,
    `Your club licence ends in ${step} day${step === 1 ? '' : 's'} (${date}).`,
    `Renew by transferring to ${enPay}, then enter the transfer reference on the renewal page.`,
  ].filter(Boolean).join(' ');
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

/** What ran out, in his words: the trial by name, otherwise the plan's own name. */
export function planLabel(mode: string, planName?: string | null) {
  const named = String(planName ?? '').trim();
  if (named) return named;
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
    `النادي: ${club}`,
    `الباقة: ${plan}`,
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
    `النادي: ${club}`,
    `الباقة: ${plan}`,
    `انتهى في: ${arabicDate(endsAt)}`,
    'الحساب مقفول، وبياناتك كلها محفوظة زي ما هي.',
    'للتجديد: صفحة الاشتراك في حساب النادي، وبعد التحويل بيتفعّل بعد المراجعة.',
  ].join('\n');
}
