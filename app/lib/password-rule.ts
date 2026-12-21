/**
 * What a password has to be, and what to say when it is not that.
 *
 * The form promised twelve characters. A password under twelve was answered
 * with "this link is invalid or expired", which sends the person to request a
 * fresh link that was never the problem: the password was simply one character
 * short of the app's own rule. The rule and its sentence live here once, so the
 * hint, the pre-submit check, the API and the message cannot drift apart again.
 *
 * Only the rule the app itself promises is enforced here. Whether the auth
 * server behind it is stricter is its answer to give, and its refusal is
 * reported as a refusal of the password (never as a broken link) without
 * inventing a rule the app has not verified.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordProblem = 'length';

export function passwordRuleProblem(value: unknown): PasswordProblem | null {
  if (typeof value !== 'string') return 'length';
  if (value.length < PASSWORD_MIN_LENGTH || value.length > PASSWORD_MAX_LENGTH) return 'length';
  return null;
}

export function passwordRuleMessage(ar: boolean): string {
  return ar
    ? `كلمة المرور لازم تكون ${PASSWORD_MIN_LENGTH} حرفًا على الأقل.`
    : `The password needs to be at least ${PASSWORD_MIN_LENGTH} characters.`;
}

/**
 * The auth server refused the password itself (GoTrue's weak_password).
 * Say that, and point at the one thing that usually fixes it, without claiming
 * a rule the app has not verified.
 */
export function passwordServerRefusalMessage(ar: boolean): string {
  return ar
    ? `الخادم رفض كلمة المرور. خليها ${PASSWORD_MIN_LENGTH} حرفًا على الأقل، وجرّب تضيف رمزًا مثل !`
    : `The server refused the password. Keep it at least ${PASSWORD_MIN_LENGTH} characters, and try adding a symbol such as !`;
}

/**
 * The sentence to show for a failed password submit.
 *
 * A password problem is never a broken link: only a request the app cannot
 * explain as a password problem falls back to the link sentence.
 */
export function passwordSubmitMessage(status: number, bodyError: string | undefined, ar: boolean): string {
  if (status === 429) return ar ? 'انتظر قليلًا قبل المحاولة مجددًا.' : 'Wait before trying again.';
  if (bodyError === 'password_rule') return passwordRuleMessage(ar);
  if (bodyError === 'weak_password') return passwordServerRefusalMessage(ar);
  return ar
    ? 'الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.'
    : 'This link is invalid or expired. Request a fresh one.';
}
