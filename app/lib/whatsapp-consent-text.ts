/**
 * The sentence a member agrees to, in one place.
 *
 * The consent record is only worth something if it says what was agreed to, not just that a
 * box was ticked: the wording can change, and a record that cannot be tied to a version of
 * the sentence cannot show which promise the member accepted. The page renders this exact
 * function, so the stored text is the rendered text by construction rather than by copy.
 *
 * No node built-ins here: the club console imports this module in the browser, where the
 * domain file that records a staff answer also runs.
 */
export const CONSENT_TEXT_VERSION = 'v2';

export function consentText(lang: 'ar' | 'en', firstName: string, club: string): string {
  return lang === 'en'
    ? `${firstName}, do you want to receive WhatsApp messages from ${club} about your membership, renewals and visits?`
    : `${firstName}، هل ترغب في استلام رسائل واتساب من ${club} عن اشتراكك والتجديد والحضور؟`;
}
