/**
 * The assistant's non-model answer path.
 *
 * When the model is slow, busy or returns nothing, the member must still get a
 * real answer with a real next step. This module answers from the same static
 * screen guide the model is given, and picks the section the panel can open.
 *
 * It also checks the model's own answer for a navigation promise it did not
 * back with the openSection tool, because an assistant that says it moved the
 * user and did not is worse than one that only explains.
 */
import { GUIDE_SECTIONS, guideFor, type GuideSection } from './assistant-guide.ts';

export type Lang = 'ar' | 'en';

const STOP_AR = new Set([
  'من', 'في', 'على', 'عن', 'الى', 'إلى', 'ازاي', 'إزاي', 'ايه', 'إيه', 'هو', 'هي', 'انا', 'أنا',
  'ممكن', 'لو', 'و', 'او', 'أو', 'ده', 'دي', 'دا', 'اللي', 'التي', 'الذي', 'كان', 'يكون',
  'عايز', 'عاوز', 'اريد', 'أريد', 'محتاج', 'بس', 'مع', 'كل', 'بعد', 'قبل', 'فين', 'وين',
]);
const STOP_EN = new Set([
  'how', 'do', 'i', 'the', 'a', 'an', 'to', 'is', 'are', 'can', 'where', 'what', 'my', 'in',
  'on', 'of', 'for', 'and', 'or', 'it', 'this', 'that', 'there', 'with', 'me', 'you', 'we',
]);

/** Fold Arabic spelling variants so «إضافة» matches «اضافه» and «عضو» matches «أعضاء». */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function tokens(input: string): string[] {
  return normalize(input)
    .split(' ')
    .map((word) => word.replace(/^ال/, ''))
    .filter((word) => word.length > 1 && !STOP_AR.has(word) && !STOP_EN.has(word));
}

/**
 * «اضيف» and «إضافة» are the same word to a member typing quickly, and the
 * first four letters of each are stable enough to match them without a stemmer.
 */
function same(a: string, b: string): boolean {
  if (a === b) return true;
  return a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4);
}

function sectionWords(section: GuideSection, lang: Lang): { tasks: string[]; name: string[]; does: string[] } {
  const tasks = tokens(lang === 'ar' ? section.tasksAr.join(' ') : section.tasksEn.join(' '));
  const name = tokens(lang === 'ar' ? section.ar : section.en);
  const does = tokens(lang === 'ar' ? section.doesAr : section.doesEn);
  return { tasks, name, does };
}

/**
 * The section a question is about, or undefined when the guide does not cover it.
 * Deterministic: same question, same answer, no model involved.
 */
export function matchSection(message: string, lang: Lang = 'ar'): string | undefined {
  const asked = tokens(message);
  if (asked.length === 0) return undefined;
  let best: { id: string; score: number } | undefined;
  for (const section of GUIDE_SECTIONS) {
    const words = sectionWords(section, lang);
    let score = 0;
    for (const word of asked) {
      if (words.tasks.some((task) => same(task, word))) score += 3;
      if (words.name.some((name) => same(name, word))) score += 2;
      if (words.does.some((entry) => same(entry, word))) score += 1;
      // A task phrase that contains the asked word, e.g. «حضور» inside «تسجيل حضور عضو».
      else if (words.tasks.some((task) => task.includes(word) && word.length >= 4)) score += 1;
    }
    if (!best || score > best.score) best = { id: section.id, score };
  }
  return best && best.score >= 3 ? best.id : undefined;
}

/** What the guide itself says about a section, in the assistant's voice. */
export function guideAnswer(
  message: string,
  lang: Lang = 'ar',
  currentSection?: string
): { reply: string; section?: string } {
  const section = matchSection(message, lang) ?? (currentSection && guideFor(currentSection) ? currentSection : undefined);
  const entry = section ? guideFor(section) : undefined;
  if (!entry) {
    return {
      reply:
        lang === 'ar'
          ? 'المساعد مشغول دلوقتي، والسؤال ده مش موجود في دليل الشاشات. جرّب تسأل باسم الشاشة اللي محتاجها، أو ابعت لنا من صفحة طلبات الدعم.'
          : 'The assistant is busy right now and the screen guide does not cover that. Try naming the screen you need, or write to us from the support requests page.',
    };
  }
  const reply =
    lang === 'ar'
      ? `${entry.doesAr}\nتقدر تبدأ من «${entry.ar}»، والزر تحت يفتحه لك.`
      : `${entry.doesEn}\nStart from “${entry.en}” — the button below opens it.`;
  return { reply, section: entry.id };
}

const PROMISE = [
  /سأقوم\s+بنقلك/,
  /سأنقلك/,
  /سأفتح\s+لك/,
  /هأنقلك/,
  /سأذهب\s+بك/,
  /بنقلك\s+إلى\s+هناك/,
  /\bI\s*(?:'|’)?ll\s+take\s+you\b/i,
  /\bI\s*(?:'|’)?ll\s+open\b/i,
  /\btaking\s+you\s+there\b/i,
];

/** Did the answer say it would move the user? */
export function claimsNavigation(reply: string): boolean {
  return PROMISE.some((pattern) => pattern.test(reply));
}

/** Drop the sentences that promise a move, keeping the rest of the answer. */
export function stripPromise(reply: string): string {
  const sentences = reply.split(/(?<=[.!؟?])\s+|\n+/);
  const kept = sentences.filter((sentence) => !claimsNavigation(sentence));
  return kept.join(' ').replace(/\s+/g, ' ').trim();
}

/** The section a reply names, so a real promise can be backed by a real action. */
export function sectionNamedIn(reply: string, lang: Lang = 'ar'): string | undefined {
  const said = normalize(reply);
  for (const section of GUIDE_SECTIONS) {
    if (said.includes(normalize(section.ar)) || said.includes(normalize(section.en))) return section.id;
  }
  return undefined;
}
