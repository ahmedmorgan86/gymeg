/**
 * The one place that turns a question, the screen the member is on and whatever
 * the model returned into the answer the panel shows.
 *
 * It is pure and server-free so the same decision can be proven without a
 * database, a session or a model call: the route uses it, the tests use it, and
 * the browser proof renders it in the real panel.
 *
 * Rules it enforces, in order:
 * - an answer that promises to move the member is only allowed when the panel
 *   really moves them, so the promise sentence is stripped and the destination
 *   becomes the panel's action;
 * - a screen the question itself names wins over the model's guess, because the
 *   panel opens the destination as part of answering;
 * - when there is no model answer at all, the screen guide answers instead, with
 *   the reason said in plain words rather than an error line.
 */
import {
  claimsNavigation,
  guideAnswer,
  matchSection,
  sectionNamedIn,
  stripPromise,
  type Lang,
} from './assistant-fallback.ts';

export type ModelAnswer =
  | { ok: true; reply: string; section?: string }
  | { ok: false; reason: 'busy' | 'upstream' | 'empty' };

/**
 * Why the guide is answering instead of the model.
 * - `cap`: this person or club used today's model questions;
 * - `busy`: every free model is out of quota right now;
 * - `unavailable`: no key, an upstream fault, or the counter store was down.
 */
export type GuideReason = 'cap' | 'busy' | 'unavailable';

export type AssistantReply = {
  reply: string;
  /** The screen the panel opens; absent when the answer is about the screen already open. */
  section?: string;
  source: 'model' | 'guide';
  /** Said under the answer when the guide answered for a reason the member can understand. */
  notice?: string;
};

/** The reason the guide answered, in the member's words. A cap and a busy model are not the same thing. */
export function guideNotice(reason: GuideReason, lang: Lang): string | undefined {
  if (reason === 'unavailable') return undefined;
  if (lang === 'ar') {
    return reason === 'cap'
      ? 'الرد ده من دليل الشاشات لأن أسئلة المساعد النهاردة خلصت.'
      : 'الرد ده من دليل الشاشات لأن المساعد مشغول دلوقتي.';
  }
  return reason === 'cap'
    ? "This answer comes from the app guide because today's assistant questions are used up."
    : 'This answer comes from the app guide because the assistant is busy right now.';
}

export function composeAssistantReply(input: {
  message: string;
  /** The section the panel is showing. */
  section?: string;
  lang: Lang;
  /** `null`/absent means no model answer was attempted or it failed. */
  model?: ModelAnswer | null;
  guideReason?: GuideReason;
}): AssistantReply {
  const { message, lang } = input;
  const here = input.section;
  let reply = '';
  let section: string | undefined;
  let source: 'model' | 'guide' = 'guide';

  if (input.model?.ok) {
    reply = input.model.reply.trim();
    section = input.model.section;
    source = 'model';
    if (reply && claimsNavigation(reply)) {
      const named = sectionNamedIn(reply, lang) ?? matchSection(message, lang);
      if (!section && named) section = named;
      const kept = stripPromise(reply);
      // A reply that was nothing but the promise is not an answer: the guide's
      // own words take its place, and the destination it named is kept.
      reply = kept;
    }
  }

  if (!reply) {
    const fallback = guideAnswer(message, lang, here);
    reply = fallback.reply;
    if (!section) section = fallback.section;
    source = 'guide';
  }

  // The screen the member asked for wins, whichever path answered.
  const said = matchSection(message, lang);
  if (said) section = said;

  const result: AssistantReply = { reply, section, source };
  if (source === 'guide') {
    const notice = guideNotice(input.guideReason ?? 'unavailable', lang);
    if (notice) result.notice = notice;
  }
  return result;
}
