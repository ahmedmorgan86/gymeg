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




/**
 * The words that name each screen, taken from the guide's own tasks.
 *
 * Matching is by distinctive phrase, not by fuzzy similarity: two screens that
 * both mention «عضو» are not a reason to jump the member anywhere. When the
 * question fits more than one screen, or none clearly, there is no section and
 * the panel offers no button. A wrong jump is worse than no jump.
 */
const SCREEN_WORDS: Array<{ id: string; words: string[] }> = [
  { id: 'overview', words: ['ابدا يومك', 'ملخص اليوم', 'start here', 'overview', 'dashboard'] },
  { id: 'memberConsole', words: ['تسجيل حضور', 'كود العضو', 'باركود', 'الاستقبال', 'reception', 'check in', 'check-in'] },
  { id: 'memberConsole', words: ['اضافه عضو', 'اضيف عضو', 'عضو جديد', 'تعديل بيانات عضو', 'ارشفه عضو', 'add a member', 'add member', 'new member', 'edit a member'] },
  { id: 'operations', words: ['سعر خطه', 'الخطه', 'مستحقات', 'متاخرات', 'plan price', 'overdue'] },
  { id: 'attendance', words: ['المتواجدين', 'حضور يوم', 'سجل الحضور', 'attendance', 'who is inside'] },
  { id: 'cards', words: ['كارت', 'كرت العضو', 'طباعه كارت', 'print a card', 'card'] },
  { id: 'classes', words: ['حصه', 'حجوزات', 'موعد حصه', 'class booking', 'classes', 'booking'] },
  { id: 'training', words: ['برنامج تدريبي', 'training program'] },
  { id: 'coaches', words: ['مدرب', 'coach'] },
  { id: 'shifts', words: ['شيفت', 'shift'] },
  { id: 'competitions', words: ['بطوله', 'انجاز', 'competition', 'achievement'] },
  { id: 'book', words: ['الخزنه', 'مصروف', 'مورد', 'cash box', 'expense', 'supplier'] },
  { id: 'finance', words: ['تسجيل دفعه', 'غير المدفوع', 'تحصيل', 'collect a payment', 'unpaid', 'payment'] },
  { id: 'shop', words: ['منتج', 'مخزون', 'المتجر', 'product', 'stock', 'shop'] },
  { id: 'pulse', words: ['قريبه من الانتهاء', 'عضو غائب', 'expiring', 'absent'] },
  { id: 'reports', words: ['تقرير', 'تقارير', 'ايراد', 'report', 'revenue'] },
  { id: 'engagement', words: ['طلب دعم', 'متابعه عضو', 'support request', 'follow up', 'follow-up'] },
  { id: 'community', words: ['رسائل الاعضاء', 'الرد علي عضو', 'member messages', 'reply to a member'] },
  { id: 'whatsapp', words: ['واتساب', 'whatsapp'] },
  { id: 'announcements', words: ['اعلان صوتي', 'تجربه صوت', 'voice announcement', 'voice note'] },
  { id: 'music', words: ['موسيقي', 'مستوي الصوت', 'music', 'volume'] },
  { id: 'hr', words: ['موظف', 'راتب', 'employee', 'salary', 'payroll'] },
  { id: 'users', words: ['صلاحيه', 'مستخدم جديد', 'permission', 'user role', 'access'] },
  { id: 'import', words: ['استيراد', 'نسخه احتياطيه', 'import', 'backup'] },
  { id: 'activity', words: ['سجل النشاط', 'اخر التغييرات', 'activity log', 'audit log'] },
  { id: 'settings', words: ['اسم النادي', 'شعار', 'فرع', 'الوان', 'club name', 'logo', 'branch', 'colours', 'colors'] },
];

/**
 * The section a question is about, or undefined when the guide does not cover it
 * clearly. Deterministic: same question, same answer, no model involved.
 */
export function matchSection(message: string, lang: Lang = 'ar'): string | undefined {
  const said = ` ${normalize(message)} `;
  if (!said.trim()) return undefined;
  const scored: Array<{ id: string; score: number }> = [];
  for (const screen of SCREEN_WORDS) {
    const score = screen.words.filter((word) => said.includes(` ${normalize(word)} `)).length;
    if (score > 0) scored.push({ id: screen.id, score });
  }
  if (scored.length === 0) return undefined;
  scored.sort((a, b) => b.score - a.score);
  if (scored.length > 1 && scored[1].score === scored[0].score) return undefined;
  const id = scored[0].id;
  // The guide's ids are the only sections the console can open.
  return guideFor(id) ? id : undefined;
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
      ? `${entry.doesAr}\nهفتح لك «${entry.ar}» دلوقتي.`
      : `${entry.doesEn}\nOpening “${entry.en}” for you now.`;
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

/**
 * A question that asks to add a member, so the console can open the add-member form instead of
 * only landing on the member screen. The member asked for the job, not for the room it is done in.
 */
const ADD_MEMBER_WORDS = ['اضافه عضو', 'اضيف عضو', 'عضو جديد', 'add a member', 'add member', 'new member'];

export function asksToAddMember(message: string): boolean {
  const said = ` ${normalize(message)} `;
  return ADD_MEMBER_WORDS.some((word) => said.includes(` ${normalize(word)} `));
}

/** The section a reply names, so a real promise can be backed by a real action. */
export function sectionNamedIn(reply: string, lang: Lang = 'ar'): string | undefined {
  const said = normalize(reply);
  for (const section of GUIDE_SECTIONS) {
    if (said.includes(normalize(section.ar)) || said.includes(normalize(section.en))) return section.id;
  }
  return undefined;
}
