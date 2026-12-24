/**
 * Why an action could not run, in words the owner can act on (2026-12-17).
 *
 * A control that cannot act must say why next to itself, in plain Arabic, and the reason has to be the
 * real one. "تعذر تنزيل النسخة" for a 409 clubChanged is the failure mode this file exists to stop: the
 * server knew exactly what was wrong and the screen threw that away.
 *
 * Codes are the ones our own API answers with (`{error:'clubChanged'}`, `{error:'busy'}`, ...). Anything
 * unrecognised falls back to a sentence that still says what to do, never to a silent dead button.
 */
import {refusalCode,refusalText} from './refusal.ts';

export type ActionReason = {text: string; retry: boolean};

const REASONS: Record<string, {ar: string; en: string; retry: boolean}> = {
  // The club is being written to: someone else saved, a restore is running, or the open tab is holding
  // the previous revision. The same words for the pre-click case and the 409, so the two never disagree.
  clubChanged: {ar: 'النادي قيد التعديل الآن، حاول بعد قليل', en: 'The club is being updated right now. Try again in a moment.', retry: true},
  conflict: {ar: 'النادي قيد التعديل الآن، حاول بعد قليل', en: 'The club is being updated right now. Try again in a moment.', retry: true},
  busy: {ar: 'الخادم مشغول بمعالجة الصور الآن، حاول بعد قليل', en: 'The server is busy processing photos. Try again in a moment.', retry: true},
  forbidden: {ar: 'الإجراء ده مش مسموح لدورك في النادي', en: 'Your role in this club does not allow this.', retry: false},
  auth: {ar: 'انتهت الجلسة، سجّل الدخول تاني', en: 'Your session ended. Sign in again.', retry: false},
  unauthorized: {ar: 'انتهت الجلسة، سجّل الدخول تاني', en: 'Your session ended. Sign in again.', retry: false},
  // The money form's own refusal: the amount typed is more than the package costs, so the answer names
  // the field and the fix instead of the generic "the action did not go through" (2026-12-22).
  paidExceeds: {ar: 'المبلغ المدفوع أكبر من سعر الباقة. قلّل المبلغ لحد سعر الباقة أو أقل، وبعدها احفظ.', en: 'The amount paid is more than the package price. Lower it to the price or less, then save.', retry: false},
  amount: {ar: 'المبلغ غير صالح. اكتب مبلغًا صحيحًا بالجنيه والقروش، وبعدها احفظ.', en: 'That amount is not valid. Enter a whole amount in pounds and piastres, then save.', retry: false},
  limit: {ar: 'الملف أكبر من الحد المسموح', en: 'The file is larger than the allowed limit.', retry: false},
  tooLarge: {ar: 'الملف أكبر من الحد المسموح', en: 'The file is larger than the allowed limit.', retry: false},
  timeout: {ar: 'الطلب خد وقت أطول من المتوقع، جرّب تاني', en: 'The request took longer than expected. Try again.', retry: true},
  downloadTimeout: {ar: 'الطلب خد وقت أطول من المتوقع، جرّب تاني', en: 'The request took longer than expected. Try again.', retry: true},
  network: {ar: 'الاتصال اتقطع قبل ما يكتمل الطلب، جرّب تاني', en: 'The connection dropped before the request finished. Try again.', retry: true}
};

/** The code inside a thrown error or a fetch failure, or '' when we do not know one. */
export function failureCode(error: unknown): string {
  if (typeof error === 'string') return error;
  if (!error) return '';
  const message = (error as {message?: unknown}).message;
  if (typeof message === 'string' && message) return message;
  const code = (error as {code?: unknown}).code;
  return typeof code === 'string' ? code : '';
}

/** The sentence to show, and whether offering a retry makes sense for it. */
export function actionReason(error: unknown, ar: boolean): ActionReason {
  const code = failureCode(error);
  // A licence or support refusal already has its own sentence, and it is the one the workspace shows.
  // Reading it here means a screen never answers a licence refusal with "check your connection".
  const refusal = refusalCode(code);
  if (refusal) return {text: refusalText(refusal, ar), retry: false};
  const known = REASONS[code];
  if (known) return {text: ar ? known.ar : known.en, retry: known.retry};
  if (/Failed to fetch|NetworkError|Load failed/i.test(code)) {
    return {text: ar ? REASONS.network.ar : REASONS.network.en, retry: true};
  }
  return {
    text: ar ? 'الإجراء مكتملش. جرّب تاني، ولو استمرت المشكلة أرسل لنا من صفحة الدعم.' : 'The action did not go through. Try again, and if it keeps failing send us a message from the support page.',
    retry: true
  };
}
