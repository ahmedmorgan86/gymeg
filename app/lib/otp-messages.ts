/**
 * The words the phone sign-in screen shows for each answer it can get.
 *
 * Kept out of the component so every state has exactly one message and a test
 * can read them without a browser. Two rules decide the wording:
 *
 * 1. No state may end with no words. A spinner that stops is not an answer, so
 *    every status the route can return, plus a stalled connection, has a line.
 * 2. The wait a rate limit asks for is the server's, not ours. The send limit is
 *    five codes per number per fifteen minutes, and the old fixed "wait a minute"
 *    sent people straight back into the same wall for another fourteen.
 *
 * Nothing here may reveal whether a number has an account: the send answer is
 * deliberately identical for an unknown number and a delivered code, so the
 * words for a successful send stay conditional ("if this number is registered").
 */

export type OtpLang = 'ar' | 'en';

export type OtpErrorInput = {
  status: number;
  code?: string;
  /** Seconds from the response's Retry-After header, when it carried one. */
  retryAfterSeconds?: number | null;
};

/** The Retry-After header as whole seconds. Anything unusable reads as null. */
export function otpRetrySeconds(header: string | null | undefined): number | null {
  if (!header) return null;
  const value = Number(header.trim());
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : null;
}

/** A wait at the unit a person can act on: seconds under 90, minutes above. */
export function otpWaitText(seconds: number | null, lang: OtpLang): string {
  if (seconds === null) return lang === 'ar' ? 'شوية' : 'a moment';
  if (seconds < 60) return lang === 'ar' ? `${seconds} ثانية` : `${seconds} seconds`;
  const minutes = Math.ceil(seconds / 60);
  if (lang === 'en') return minutes === 1 ? '1 minute' : `${minutes} minutes`;
  if (minutes === 1) return 'دقيقة';
  if (minutes === 2) return 'دقيقتين';
  return `${minutes} دقائق`;
}

export function otpErrorMessage(input: OtpErrorInput, lang: OtpLang): string {
  const ar = lang === 'ar';
  const code = input.code ?? '';
  const rateLimited = input.status === 429 || code === 'rate_limit';
  if (rateLimited) {
    const wait = otpWaitText(input.retryAfterSeconds ?? null, lang);
    return ar ? `محاولات كتير. استنى ${wait} وجرب تاني.` : `Too many attempts. Wait ${wait} and try again.`;
  }
  if (input.status === 503 || code === 'connection' || code === 'notSupported' || code === 'notEnabled')
    return ar
      ? 'الدخول بالكود مش متاح دلوقتي. ادخل بالبريد وكلمة المرور أو بحساب جوجل.'
      : 'Code login is unavailable right now. Sign in with email and password, or with Google.';
  if (code === 'invalid_phone')
    return ar ? 'رقم الموبايل مش صحيح. اكتبه بالشكل 01xxxxxxxxx أو +201xxxxxxxxx.' : 'That mobile number is not valid. Use 01xxxxxxxxx or +201xxxxxxxxx.';
  if (code === 'invalid_code')
    return ar ? 'الكود غلط أو انتهت صلاحيته. اطلب كود جديد.' : 'The code is wrong or has expired. Ask for a new one.';
  if (input.status === 413 || input.status === 415 || input.status === 400 || input.status === 403)
    return ar ? 'الطلب مش سليم. حدّث الصفحة وجرب تاني.' : 'That request was not valid. Reload the page and try again.';
  return ar ? 'تعذر إتمام العملية. جرب تاني.' : 'That did not work. Try again.';
}

/** The connection stalled or dropped before any answer arrived. */
export function otpNetworkMessage(lang: OtpLang): string {
  return lang === 'ar'
    ? 'الخادم ماردش. اتأكد من النت وجرب تاني.'
    : 'The server did not answer. Check your connection and try again.';
}

/**
 * Shown after a send the server accepted. Three things it must not do: say the code was
 * delivered, name a channel the club does not have, or promise a time the outbox cannot
 * keep - the route queues a row and a worker sends it, so "arrives in a minute" is a
 * promise no one in this path can make. The route reports the channel it queued on, so
 * the sentence is built from that; with no channel it names neither.
 */
export function otpSendNotice(lang: OtpLang, channel?: string | null): string {
  const kind = String(channel ?? '').toLowerCase();
  if (lang === 'ar') {
    const line = kind === 'sms' ? 'SMS النادي' : kind === 'whatsapp' ? 'واتساب النادي' : 'قناة النادي (واتساب أو SMS)';
    return `لو الرقم ده متسجل عندنا، طلبنا كود للرقم ده على ${line}. لو مجاش، يبقى الرقم مش على حساب دخول — سجّل بالبريد وكلمة المرور.`;
  }
  const line = kind === 'sms' ? 'the club SMS line' : kind === 'whatsapp' ? 'the club WhatsApp' : 'the club line (WhatsApp or SMS)';
  return `If this number is registered with us, we requested a code for it on ${line}. If it does not arrive, the number is not on a sign-in account - sign in with email and password.`;
}

/** How long the screen waits before it stops spinning and says the server did not answer. */
export const OTP_REQUEST_TIMEOUT_MS = 25_000;
