/**
 * Which channel a member's login code will actually travel on.
 *
 * This is the branch that decides whether a club sees an honest message or a
 * dead button, and on the only production club the WhatsApp line exists, so the
 * "nothing connected" case would never show itself in a manual check. It lives
 * here, apart from the route, so it can be tested directly.
 *
 * Order: the club's own WhatsApp line first, then the club's own SMS gateway,
 * and nothing at all is a real answer, not a failure to hide.
 */

export type CodeLine = { branch?: string; session_id?: string } | null | undefined;

export type CodeChannel =
  | { channel: 'whatsapp'; branch: string; session: string }
  | { channel: 'sms' }
  | { channel: 'none' };

export function memberCodeDeliveryAnswer(input: { line?: CodeLine; smsAvailable: boolean }): CodeChannel {
  const line = input.line;
  // A connection row without a branch or a session id cannot carry a message,
  // so it counts as no line rather than a line that fails later.
  if (line && typeof line.branch === 'string' && line.branch && typeof line.session_id === 'string' && line.session_id) {
    return { channel: 'whatsapp', branch: line.branch, session: line.session_id };
  }
  if (input.smsAvailable) return { channel: 'sms' };
  return { channel: 'none' };
}

/** The words the member reads when the club has no channel at all. */
export const NO_CHANNEL_MESSAGE = {
  ar: 'ناديك غير موصول بخط واتساب أو SMS الآن، فلا توجد طريقة لإرسال رمز إليك. استخدم رقم العضوية والرقم السري.',
  en: 'Your club has no WhatsApp or SMS line connected right now, so no code can reach you. Use your membership number and PIN.',
} as const;
