/**
 * The app guide the in-app assistant answers from.
 *
 * One entry per console section. The ids must match the nav list in
 * app/workspace.tsx exactly: tests/assistant-guide.test.mjs fails when a
 * section is added there without a guide entry, so the assistant can never
 * be blind to a screen that exists.
 *
 * Nothing here is customer data: it is product documentation, written by us,
 * and it is the only app context that ever leaves the server.
 */

export type GuideSection = {
  id: string;
  ar: string;
  en: string;
  doesAr: string;
  doesEn: string;
  tasksAr: string[];
  tasksEn: string[];
};

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'overview',
    ar: 'ابدأ يومك',
    en: 'Start here',
    doesAr: 'الشاشة الأولى بعد الدخول: ملخص اليوم من حضور واشتراكات مستحقة وتنبيهات، مع اختصارات لما يحتاج انتباهك.',
    doesEn: 'The first screen after sign in: today at a glance, attendance, expiring memberships and alerts, with shortcuts to what needs attention.',
    tasksAr: ['معرفة ما يحتاج انتباهك اليوم', 'الوصول السريع لباقي الأقسام'],
    tasksEn: ['see what needs attention today', 'jump quickly to other sections'],
  },
  {
    id: 'memberConsole',
    ar: 'إدارة الأعضاء والحضور',
    en: 'Member management',
    doesAr: 'شاشة الاستقبال: تسجيل حضور بالكود أو الباركود أو الوجه، والبحث عن عضو وتجديده وإضافة ملاحظة.',
    doesEn: 'The reception screen: check members in by code, barcode or face, and search, renew or annotate a member.',
    tasksAr: ['تسجيل حضور عضو', 'تجديد اشتراك من الاستقبال', 'البحث عن عضو بالاسم أو الموبايل'],
    tasksEn: ['check a member in', 'renew a membership from reception', 'find a member by name or phone'],
  },
  {
    id: 'operations',
    ar: 'الاشتراكات والمستحقات',
    en: 'Memberships & balances',
    doesAr: 'خطط الاشتراك وأسعارها، والمستحقات المتأخرة على الأعضاء، وتحصيلها.',
    doesEn: 'Membership plans and prices, overdue balances and collecting them.',
    tasksAr: ['تعديل سعر خطة', 'معرفة المتأخرات', 'تحصيل مستحق'],
    tasksEn: ['change a plan price', 'see overdue balances', 'collect a balance'],
  },

  {
    id: 'attendance',
    ar: 'الحضور',
    en: 'Attendance',
    doesAr: 'سجل الحضور والانصراف، والمتواجدون الآن داخل النادي.',
    doesEn: 'Check-in and check-out history, and who is inside the club right now.',
    tasksAr: ['معرفة المتواجدين الآن', 'مراجعة حضور يوم معين'],
    tasksEn: ['see who is inside now', 'review a day of attendance'],
  },
  {
    id: 'cards',
    ar: 'كروت الحضور',
    en: 'Member passes',
    doesAr: 'إنشاء وطباعة كروت الحضور بالباركود أو الكود لكل عضو.',
    doesEn: 'Create and print member passes with barcodes or codes.',
    tasksAr: ['طباعة كارت عضو', 'إصدار كارت جديد'],
    tasksEn: ['print a member pass', 'issue a new pass'],
  },
  {
    id: 'classes',
    ar: 'الحصص والحجوزات',
    en: 'Classes & bookings',
    doesAr: 'جدول الحصص، والسعة، وحجوزات الأعضاء فيها.',
    doesEn: 'The class schedule, capacity and member bookings.',
    tasksAr: ['إضافة حصة', 'معرفة حجوزات حصة', 'تعديل موعد حصة'],
    tasksEn: ['add a class', 'see a class booking list', 'change a class time'],
  },
  {
    id: 'training',
    ar: 'برامج التدريب',
    en: 'Training programs',
    doesAr: 'برامج تدريب الأعضاء، وتمارينها، وإسنادها لعضو أو مجموعة.',
    doesEn: 'Member training programs, their exercises, and assigning them to a member or group.',
    tasksAr: ['إنشاء برنامج تدريبي', 'إسناد برنامج لعضو'],
    tasksEn: ['create a training program', 'assign a program to a member'],
  },
  {
    id: 'coaches',
    ar: 'المدربون الخارجيون',
    en: 'External coaches',
    doesAr: 'المدربون الخارجيون الذين يستخدمون النادي، ومواعيدهم وحسابهم.',
    doesEn: 'External coaches using the club, their schedules and their account.',
    tasksAr: ['إضافة مدرب خارجي', 'مراجعة حساب مدرب'],
    tasksEn: ['add an external coach', 'review a coach account'],
  },
  {
    id: 'shifts',
    ar: 'شيفتات الأعضاء',
    en: 'Member shifts',
    doesAr: 'توزيع الأعضاء على الشيفتات والمواعيد داخل اليوم.',
    doesEn: 'Assigning members to shifts and time slots across the day.',
    tasksAr: ['إضافة شيفت', 'توزيع عضو على شيفت'],
    tasksEn: ['add a shift', 'put a member on a shift'],
  },
  {
    id: 'competitions',
    ar: 'البطولات والإنجازات',
    en: 'Competitions & achievements',
    doesAr: 'البطولات الداخلية بين الأعضاء، والنتائج، وإنجازات الأعضاء المعروضة.',
    doesEn: 'In-club competitions between members, their results, and the member achievements shown.',
    tasksAr: ['إضافة بطولة', 'تسجيل نتيجة', 'عرض إنجاز عضو'],
    tasksEn: ['add a competition', 'record a result', 'show a member achievement'],
  },
  {
    id: 'book',
    ar: 'الخزنة والمصروفات',
    en: 'Cash desk & expenses',
    doesAr: 'الخزنة اليومية، والمصروفات، والموردون، والورديات المالية.',
    doesEn: 'The daily cash desk, expenses, suppliers and financial shifts.',
    tasksAr: ['تسجيل مصروف', 'مراجعة الخزنة', 'إضافة مورد'],
    tasksEn: ['record an expense', 'review the cash desk', 'add a supplier'],
  },
  {
    id: 'finance',
    ar: 'التحصيل',
    en: 'Collections',
    doesAr: 'المدفوعات والتحصيل: ما دُفع وما لم يُدفع، وطرق الدفع.',
    doesEn: 'Payments and collections: what was paid and what was not, and payment methods.',
    tasksAr: ['تسجيل دفعة', 'معرفة غير المدفوع'],
    tasksEn: ['record a payment', 'see unpaid items'],
  },
  {
    id: 'shop',
    ar: 'متجر المكملات',
    en: 'Supplement store',
    doesAr: 'بيع المنتجات داخل النادي، والمخزون، وإيصالات البيع.',
    doesEn: 'Selling products inside the club, stock and sale receipts.',
    tasksAr: ['بيع منتج', 'مراجعة المخزون'],
    tasksEn: ['sell a product', 'check stock'],
  },
  {
    id: 'pulse',
    ar: 'متابعة الاشتراكات',
    en: 'Membership follow-up',
    doesAr: 'الأعضاء القريبون من الانتهاء أو الغائبون، مع اقتراحات متابعة.',
    doesEn: 'Members nearing expiry or drifting away, with suggested follow-ups.',
    tasksAr: ['معرفة الاشتراكات القريبة من الانتهاء', 'متابعة عضو غائب'],
    tasksEn: ['see memberships expiring soon', 'follow up with an absent member'],
  },
  {
    id: 'reports',
    ar: 'التقارير',
    en: 'Reports',
    doesAr: 'تقارير الحضور والإيرادات والاشتراكات، وتصديرها.',
    doesEn: 'Attendance, revenue and membership reports, and exporting them.',
    tasksAr: ['تصدير تقرير', 'مراجعة إيرادات شهر'],
    tasksEn: ['export a report', 'review a month of revenue'],
  },
  {
    id: 'engagement',
    ar: 'المتابعة والدعم',
    en: 'Follow-up & support',
    doesAr: 'رسائل المتابعة مع الأعضاء، وطلبات الدعم، وحالة كل واحدة.',
    doesEn: 'Follow-up messages with members, support requests and their status.',
    tasksAr: ['مراجعة طلب دعم', 'إرسال متابعة لعضو'],
    tasksEn: ['review a support request', 'send a follow-up to a member'],
  },
  {
    id: 'community',
    ar: 'رسائل الأعضاء',
    en: 'Member messages',
    doesAr: 'محادثات الأعضاء مع النادي من تطبيق العضو، والرد عليها.',
    doesEn: 'Member conversations with the club from the member app, and replying to them.',
    tasksAr: ['الرد على عضو', 'معرفة من ينتظر ردًا'],
    tasksEn: ['reply to a member', 'see who is waiting for a reply'],
  },
  {
    id: 'whatsapp',
    ar: 'رسائل النادي',
    en: 'Club messages',
    doesAr: 'واتساب النادي: الربط، والقوالب، والإرسال اليدوي للأعضاء.',
    doesEn: 'The club WhatsApp: connecting it, templates and sending to members manually.',
    tasksAr: ['ربط واتساب النادي', 'إرسال رسالة لعضو'],
    tasksEn: ['connect the club WhatsApp', 'message a member'],
  },
  {
    id: 'announcements',
    ar: 'الرسائل الصوتية',
    en: 'Voice announcements',
    doesAr: 'إعلانات صوتية داخل النادي تُشغَّل على السماعات.',
    doesEn: 'In-club voice announcements played on the speakers.',
    tasksAr: ['إرسال إعلان صوتي', 'تجربة صوت'],
    tasksEn: ['send a voice announcement', 'test the sound'],
  },
  {
    id: 'music',
    ar: 'موسيقى النادي',
    en: 'Music room',
    doesAr: 'موسيقى النادي وقوائم التشغيل والتحكم في الصوت.',
    doesEn: 'Club music, playlists and volume control.',
    tasksAr: ['تشغيل قائمة', 'تغيير مستوى الصوت'],
    tasksEn: ['start a playlist', 'change the volume'],
  },
  {
    id: 'hr',
    ar: 'الموظفون والرواتب',
    en: 'Staff & payroll',
    doesAr: 'بيانات الموظفين، والحضور، والرواتب والمستحقات.',
    doesEn: 'Staff records, attendance, payroll and dues.',
    tasksAr: ['إضافة موظف', 'مراجعة راتب'],
    tasksEn: ['add a staff member', 'review payroll'],
  },
  {
    id: 'users',
    ar: 'المستخدمون والصلاحيات',
    en: 'Users & permissions',
    doesAr: 'من يدخل النظام وبأي دور وصلاحية: مالك، مدير، استقبال، مدرب.',
    doesEn: 'Who can sign in and with which role: owner, manager, reception, coach.',
    tasksAr: ['إضافة مستخدم', 'تغيير صلاحية مستخدم', 'إلغاء وصول'],
    tasksEn: ['add a user', 'change a user role', 'revoke access'],
  },
  {
    id: 'import',
    ar: 'الاستيراد والنسخ',
    en: 'Import & backups',
    doesAr: 'استيراد الأعضاء من ملف، وأخذ نسخة احتياطية واستعادتها.',
    doesEn: 'Importing members from a file, and taking or restoring a backup.',
    tasksAr: ['استيراد أعضاء من ملف', 'أخذ نسخة احتياطية'],
    tasksEn: ['import members from a file', 'take a backup'],
  },
  {
    id: 'activity',
    ar: 'سجل النشاط',
    en: 'Activity',
    doesAr: 'سجل ما حدث في النادي: من فعل ماذا ومتى.',
    doesEn: 'The record of what happened in the club: who did what and when.',
    tasksAr: ['معرفة آخر التغييرات', 'تتبع من عدل بيانات'],
    tasksEn: ['see recent changes', 'trace who changed data'],
  },
  {
    id: 'settings',
    ar: 'الإعدادات',
    en: 'Settings',
    doesAr: 'إعدادات النادي: الاسم والشعار والألوان والفروع والاشتراك والنسخ الاحتياطي.',
    doesEn: 'Club settings: name, logo, colours, branches, subscription and backups.',
    tasksAr: ['تغيير اسم النادي أو شعاره', 'إضافة فرع', 'تغيير الألوان'],
    tasksEn: ['change the club name or logo', 'add a branch', 'change the colours'],
  },
];

export const SECTION_IDS: string[] = GUIDE_SECTIONS.map((s) => s.id);

export function guideFor(id: string): GuideSection | undefined {
  return GUIDE_SECTIONS.find((s) => s.id === id);
}

/**
 * A reply must never carry an internal section id: the member reads the screen's own name.
 * The ids are in the prompt only so the model can name a destination in its structured field,
 * and it used to repeat them in the answer itself ("use the memberConsole section").
 */
export function replyLang(text: string, fallback: 'ar' | 'en'): 'ar' | 'en' {
  // The first letters of the answer decide it: an English sentence that quotes an Arabic screen name
  // still opens in English, and an Arabic sentence that quotes an English one still opens in Arabic.
  // Counting letters instead let a short Arabic sentence around a long English name flip to English.
  const first = /[A-Za-z]|[\u0600-\u06FF]/.exec(text);
  if (!first) return fallback;
  return /[A-Za-z]/.test(first[0]) ? 'en' : 'ar';
}

export function replaceSectionIds(text: string, lang: 'ar' | 'en'): string {
  // The name has to match the sentence around it, not the interface. An English question asked on
  // an Arabic screen was answered in English with the Arabic section name inside it - «use the
  // "إدارة الأعضاء والحضور" section» - which tells an English reader to look for a label that is not
  // on their screen (audit, 23 December 2026). The language of the answer decides the name.
  const target = replyLang(text, lang);
  let out = text;
  for (const section of GUIDE_SECTIONS) {
    const name = target === 'ar' ? section.ar : section.en;
    const other = target === 'ar' ? section.en : section.ar;
    out = out.replace(new RegExp(`\\b${section.id}\\b`, 'g'), name);
    if (other && other !== name) out = out.split(other).join(name);
  }
  return out;
}

/** The compact guide text that goes into the model prompt, in the user's language. */
export function guideText(lang: 'ar' | 'en'): string {
  const rule = lang === 'ar'
    ? 'اسم القسم بيتبع لغة ردك: رد عربي يكتب الاسم العربي، ورد إنجليزي يكتب الاسم الإنجليزي. العمودين التاني والتالت هما الاسمان، والمعرّف الإنجليزي الأول للتنظيم بس — متكتبهوش في ردك أبدًا.'
    : 'The section name follows the language of your answer: an Arabic answer uses the Arabic name, an English answer uses the English name. The second and third columns are those two names; the English id on the left is for structure only - never repeat it in your answer.';
  return [rule, ...GUIDE_SECTIONS.map((s) => {
    const does = lang === 'ar' ? s.doesAr : s.doesEn;
    const tasks = (lang === 'ar' ? s.tasksAr : s.tasksEn).join(lang === 'ar' ? '، ' : ', ');
    return `- ${s.id} | ${s.ar} | ${s.en} | ${does} | ${lang === 'ar' ? 'أمثلة' : 'examples'}: ${tasks}`;
  })].join('\n');
}
