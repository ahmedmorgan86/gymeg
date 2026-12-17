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
export const ENDED_ALERT_EVENT = 'انتهى اشتراك نادي';
export function endedAlertDetail(club: string, mode: string, endsAt: string) {
  const date = endsAt.slice(0, 10);
  return {
    'النادي': club.slice(0, 60),
    'النوع': mode === 'trial' ? 'تجربة مجانية' : 'اشتراك',
    'انتهى في': date,
    'الإجراء': 'افتح /platform للتفعيل أو الإيقاف',
  };
}
