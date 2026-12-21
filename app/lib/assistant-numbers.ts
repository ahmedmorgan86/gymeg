/**
 * The in-app assistant never states a figure (2026-12-17).
 *
 * The user's rule: use AI where ambiguity exists, deterministic code where certainty is required. This
 * assistant has exactly one function, openSection, and no data function at all, so a digit in its answer
 * is the model's own arithmetic or its memory of a screen, never a number a server computed.
 *
 * The guard replaces such an answer with the guide's answer for the same question. It fails closed: if the
 * check itself throws, or the guide cannot answer without a figure either, the caller gets a safe line
 * that states no number at all, never the model's text.
 */
export type AssistantLang = 'ar' | 'en';

const DIGITS = /[0-9\u0660-\u0669\u06F0-\u06F9]/;

/** What the panel says when neither the model nor the guide may state a figure. It names no number. */
export const SAFE_FIGURE_REPLY: Record<AssistantLang, string> = {
  ar: 'الرقم ده بيتحسب على الشاشة نفسها، فمش هقولك رقم من عندي. أقدر أفتحلك الشاشة اللي فيها الرقم.',
  en: 'That figure is calculated on the screen itself, so I will not give you a number of my own. I can open the screen that shows it.',
};

/** Any digit, Latin or Arabic-Indic. A spelled-out number is not caught here; see the prompt rule. */
export function statesFigure(text: string): boolean {
  return typeof text === 'string' && DIGITS.test(text);
}

export type FigureGuard = {reply: string; replaced: boolean; failed: boolean; section?: string};

export function guardFigureReply(input: {
  reply: string;
  lang: AssistantLang;
  /** The guide's answer for the same question, asked only when the model's reply states a figure. */
  guideReply: () => {reply: string; section?: string} | null | undefined;
}): FigureGuard {
  try {
    if (!statesFigure(input.reply)) return {reply: input.reply, replaced: false, failed: false};
    const guide = input.guideReply();
    if (guide && guide.reply && !statesFigure(guide.reply)) {
      return {reply: guide.reply, replaced: true, failed: false, section: guide.section};
    }
    return {reply: SAFE_FIGURE_REPLY[input.lang], replaced: true, failed: true};
  } catch {
    return {reply: SAFE_FIGURE_REPLY[input.lang], replaced: true, failed: true};
  }
}
