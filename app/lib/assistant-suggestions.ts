/**
 * Opening questions for the in-app assistant, one set per console section.
 *
 * The chips used to be three global questions wherever the member stood, so a
 * receptionist on the attendance screen was offered "how do I connect WhatsApp".
 * These follow the screen, and each one is phrased so the guide entry for that
 * same section can answer it: the panel sends the question with the section id.
 *
 * `needs` keeps a chip off a screen the signed-in role cannot act on: 'manage'
 * means the role can edit the club's data, 'admin' means owner-level screens.
 */
export type SuggestionNeed = 'manage' | 'admin';

export type Suggestion = { ar: string; en: string; needs?: SuggestionNeed };

export const SECTION_SUGGESTIONS: Record<string, Suggestion[]> = {
  overview: [
    { ar: 'إيه اللي محتاج تركيزي النهاردة؟', en: 'What needs my attention today?' },
    { ar: 'إزاي أشوف الاشتراكات اللي قربت تخلص؟', en: 'How do I see memberships that are about to expire?' },
    { ar: 'إزاي أفتح شاشة الحضور؟', en: 'How do I open the attendance screen?' },
  ],
  memberConsole: [
    { ar: 'إزاي أسجل حضور عضو؟', en: 'How do I check a member in?' },
    { ar: 'إزاي أضيف عضو جديد؟', en: 'How do I add a new member?' },
    { ar: 'إزاي أجدّد اشتراك من الاستقبال؟', en: 'How do I renew a membership from reception?' },
    { ar: 'إزاي ألاقي عضو بالموبايل؟', en: 'How do I find a member by phone number?' },
  ],
  operations: [
    { ar: 'إزاي أعرف مين عليه مستحقات؟', en: 'How do I see who owes money?' },
    { ar: 'إزاي أسجل دفعة على حساب عضو؟', en: 'How do I record a payment on a member account?' },
    { ar: 'إزاي أوقف اشتراك عضو مؤقتًا؟', en: 'How do I freeze a membership?' },
  ],
  attendance: [
    { ar: 'إزاي أشوف حضور النهاردة؟', en: "How do I see today's check-ins?" },
    { ar: 'إزاي أسجل حضور يدوي؟', en: 'How do I check someone in by hand?' },
    { ar: 'إزاي أراجع حضور يوم معين؟', en: 'How do I review one day of attendance?' },
  ],
  cards: [
    { ar: 'إزاي أصدر كارت حضور لعضو؟', en: 'How do I issue a member pass?' },
    { ar: 'إزاي أوقف كارت ضايع؟', en: 'How do I block a lost pass?' },
    { ar: 'إزاي أغيّر كود الكارت؟', en: 'How do I change a pass code?' },
  ],
  classes: [
    { ar: 'إزاي أضيف حصة جديدة؟', en: 'How do I add a class?' },
    { ar: 'إزاي أعرف مين حجز في الحصة؟', en: 'How do I see who booked a class?' },
    { ar: 'إزاي ألغي حصة؟', en: 'How do I cancel a class?' },
  ],
  training: [
    { ar: 'إزاي أعمل برنامج تدريب لعضو؟', en: 'How do I build a training program for a member?' },
    { ar: 'إزاي أتابع تقدم العضو في التمرين؟', en: "How do I follow a member's training progress?" },
  ],
  coaches: [
    { ar: 'إزاي أضيف مدرب خارجي؟', en: 'How do I add an external coach?', needs: 'manage' },
    { ar: 'إزاي أراجع حساب مدرب خارجي؟', en: 'How do I review an external coach account?', needs: 'manage' },
  ],
  shifts: [
    { ar: 'إزاي أضيف شيفت لعضو؟', en: 'How do I add a member shift?', needs: 'manage' },
    { ar: 'إزاي أشوف الشيفتات المتاحة النهاردة؟', en: "How do I see today's available shifts?", needs: 'manage' },
  ],
  competitions: [
    { ar: 'إزاي أعمل بطولة جديدة؟', en: 'How do I create a competition?', needs: 'manage' },
    { ar: 'إزاي أسجل عضو في بطولة؟', en: 'How do I enter a member in a competition?', needs: 'manage' },
  ],
  book: [
    { ar: 'إزاي أسجل مصروف من الخزنة؟', en: 'How do I record an expense from the cash desk?', needs: 'manage' },
    { ar: 'إزاي أعرف رصيد الخزنة؟', en: 'How do I see the cash balance?', needs: 'manage' },
    { ar: 'إزاي أضيف مورد للخزنة؟', en: 'How do I add a supplier to the cash desk?', needs: 'manage' },
  ],
  finance: [
    { ar: 'إزاي أحصّل المتأخرات؟', en: 'How do I collect overdue balances?' },
    { ar: 'إزاي أبعت تذكير لعضو عليه فلوس؟', en: 'How do I remind a member who owes money?' },
    { ar: 'إزاي أشوف التحصيل الشهري؟', en: "How do I see this month's collections?" },
  ],
  shop: [
    { ar: 'إزاي أضيف منتج للمتجر؟', en: 'How do I add a product to the store?' },
    { ar: 'إزاي أسجل عملية بيع؟', en: 'How do I record a sale?' },
    { ar: 'إزاي أعرف اللي خلص من المخزون؟', en: 'How do I see what is out of stock?' },
  ],
  pulse: [
    { ar: 'إزاي أعرف الأعضاء اللي وقفوا جايين؟', en: 'How do I see members who stopped coming?' },
    { ar: 'إزاي أبعت متابعة لعضو؟', en: 'How do I follow up with a member?' },
  ],
  reports: [
    { ar: 'فين تقارير الإيرادات؟', en: 'Where are the revenue reports?' },
    { ar: 'إزاي أعرف عدد الأعضاء الجدد الشهر ده؟', en: 'How do I see new members this month?' },
    { ar: 'إزاي أطلع تقرير الاشتراكات المنتهية؟', en: 'How do I report expired memberships?' },
  ],
  engagement: [
    { ar: 'إزاي أتابع الأعضاء اللي محتاجين دعم؟', en: 'How do I follow members who need support?', needs: 'manage' },
    { ar: 'إزاي أسجل متابعة مع عضو؟', en: 'How do I log a follow-up with a member?', needs: 'manage' },
  ],
  community: [
    { ar: 'إزاي أرد على رسائل الأعضاء؟', en: 'How do I reply to member messages?', needs: 'manage' },
    { ar: 'إزاي أعرف الرسائل اللي مستنية رد؟', en: 'How do I see messages waiting for a reply?', needs: 'manage' },
  ],
  whatsapp: [
    { ar: 'إزاي أربط واتساب النادي؟', en: 'How do I connect the club WhatsApp?', needs: 'manage' },
    { ar: 'إزاي أتأكد إن الواتساب شغال؟', en: 'How do I check the WhatsApp connection is working?', needs: 'manage' },
    { ar: 'إزاي أبعت رسالة جماعية؟', en: 'How do I send a broadcast message?', needs: 'manage' },
  ],
  announcements: [
    { ar: 'إزاي أسجل رسالة صوتية؟', en: 'How do I record a voice announcement?' },
    { ar: 'إزاي أختار الأجهزة اللي هتشغل الرسالة؟', en: 'How do I pick which devices play the announcement?' },
  ],
  music: [
    { ar: 'إزاي أشغل موسيقى في النادي؟', en: 'How do I play music in the club?' },
    { ar: 'إزاي أوقف الموسيقى؟', en: 'How do I stop the music?' },
  ],
  hr: [
    { ar: 'إزاي أضيف موظف؟', en: 'How do I add a staff member?', needs: 'manage' },
    { ar: 'إزاي أحسب رواتب الشهر ده؟', en: "How do I work out this month's payroll?", needs: 'manage' },
    { ar: 'إزاي أسجل سلفة أو خصم لموظف؟', en: 'How do I record an advance or deduction for staff?', needs: 'manage' },
  ],
  users: [
    { ar: 'إزاي أضيف مستخدم جديد؟', en: 'How do I add a user?', needs: 'admin' },
    { ar: 'إزاي أحدد صلاحيات المستخدم؟', en: "How do I set a user's permissions?", needs: 'admin' },
  ],
  import: [
    { ar: 'إزاي أستورد أعضاء من ملف؟', en: 'How do I import members from a file?', needs: 'admin' },
    { ar: 'إزاي أعمل نسخة احتياطية؟', en: 'How do I take a backup?', needs: 'admin' },
  ],
  activity: [
    { ar: 'إزاي أشوف آخر العمليات في النادي؟', en: 'How do I see recent activity in the club?' },
    { ar: 'إزاي أعرف مين عمل التعديل ده؟', en: 'How do I see who made a change?' },
  ],
  settings: [
    { ar: 'إزاي أغيّر اسم النادي أو اللوجو؟', en: 'How do I change the club name or logo?' },
    { ar: 'إزاي أغيّر تصميم النادي؟', en: 'How do I change the club design?' },
  ],
};

/** The three questions every screen falls back to when it has no list of its own. */
export const GENERAL_SUGGESTIONS: Suggestion[] = [
  { ar: 'إزاي أضيف عضو؟', en: 'How do I add a member?' },
  { ar: 'فين تقارير الإيرادات؟', en: 'Where are the revenue reports?' },
  { ar: 'إزاي أربط واتساب النادي؟', en: 'How do I connect the club WhatsApp?' },
];

export type SuggestionContext = { canManage: boolean; isAdmin: boolean };

/**
 * The chips for one screen, in the member's language. Screens a role cannot act
 * on keep their chips but drop the ones that need a permission it does not have;
 * a screen left with nothing falls back to the general set.
 */
export function suggestionsFor(
  section: string,
  ar: boolean,
  ctx: SuggestionContext,
  limit = 4,
): string[] {
  const allowed = (s: Suggestion) =>
    !s.needs || (s.needs === 'manage' ? ctx.canManage : ctx.isAdmin);
  const own = (SECTION_SUGGESTIONS[section] ?? []).filter(allowed);
  const list = own.length ? own : GENERAL_SUGGESTIONS.filter(allowed);
  return list.slice(0, limit).map((s) => (ar ? s.ar : s.en));
}
