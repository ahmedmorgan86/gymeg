import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GUIDE_SECTIONS, SECTION_IDS, guideFor, guideText, replaceSectionIds, sectionsNamedBy} from '../app/lib/assistant-guide.ts';

const source = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');

/** The console nav list, read from the file that renders it. */
function consoleNavIds() {
  const start = source.indexOf('const nav:');
  assert.ok(start > 0, 'workspace.tsx still declares the console nav list');
  const end = source.indexOf('const navOrder:', start);
  assert.ok(end > start, 'workspace.tsx still declares navOrder after nav');
  const block = source.slice(start, end);
  return [...block.matchAll(/id:"([A-Za-z]+)"/g)].map((m) => m[1]);
}

test('every console section has a guide entry, and no guide entry is orphaned', () => {
  const nav = consoleNavIds();
  assert.ok(nav.length >= 20, `nav list parsed (${nav.length} sections)`);
  const missing = nav.filter((id) => !SECTION_IDS.includes(id));
  const extra = SECTION_IDS.filter((id) => !nav.includes(id));
  assert.deepEqual(missing, [], 'sections the assistant would be blind to');
  assert.deepEqual(extra, [], 'guide entries for sections that do not exist');
  assert.equal(new Set(SECTION_IDS).size, SECTION_IDS.length, 'section ids are unique');
});

test('navOrder only names sections that exist', () => {
  const start = source.indexOf('const navOrder:');
  const block = source.slice(start, source.indexOf(';', start));
  const order = [...block.matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
  assert.ok(order.length >= 20, `navOrder parsed (${order.length} ids)`);
  const unknown = order.filter((id) => !SECTION_IDS.includes(id));
  assert.deepEqual(unknown, []);
});

test('every entry carries both languages and at least two example tasks', () => {
  for (const s of GUIDE_SECTIONS) {
    assert.ok(s.ar.trim().length > 1, `${s.id} has an Arabic title`);
    assert.ok(s.en.trim().length > 1, `${s.id} has an English title`);
    assert.ok(s.doesAr.trim().length > 20, `${s.id} explains itself in Arabic`);
    assert.ok(s.doesEn.trim().length > 20, `${s.id} explains itself in English`);
    assert.ok(s.tasksAr.length >= 2 && s.tasksEn.length >= 2, `${s.id} lists example tasks in both languages`);
  }
});

test('the prompt guide is a naming rule, then one line per section with its id', () => {
  for (const lang of ['ar', 'en']) {
    const text = guideText(lang);
    const lines = text.split('\n');
    // The first line tells the model to name a section the way the second column does, because
    // the ids were being repeated in answers the member reads.
    assert.equal(lines.length, GUIDE_SECTIONS.length + 1);
    assert.ok(!lines[0].startsWith('- '), `${lang} rule line is not a section line`);
    for (const s of GUIDE_SECTIONS) {
      const line = lines.find((l) => l.startsWith(`- ${s.id} |`));
      assert.ok(line, `${lang} guide line for ${s.id}`);
      assert.ok(line.includes(lang === 'ar' ? s.ar : s.en), `${lang} line for ${s.id} uses the nav title`);
    }
  }
});

test('a reply that names an internal id is rewritten to the screen name', () => {
  const ar = replaceSectionIds('افتح memberConsole وضيف العضو من هناك', 'ar');
  assert.ok(!ar.includes('memberConsole'), 'no id survives in the Arabic answer');
  assert.ok(ar.includes(guideFor('memberConsole').ar), 'the Arabic answer names the screen');
  const en = replaceSectionIds('Please use the memberConsole section', 'en');
  assert.equal(en, 'Please use the Member management section');
  // A word that merely contains an id is left alone: only the whole id is replaced.
  assert.equal(replaceSectionIds('memberConsoles', 'en'), 'memberConsoles');
});

test('the guide never carries anything that looks like customer data', () => {
  const text = guideText('ar') + guideText('en');
  assert.doesNotMatch(text, /\+?\d{7,}/, 'no phone numbers in the guide');
  assert.doesNotMatch(text, /@/, 'no email addresses in the guide');
});

test('guideFor resolves a section and rejects an unknown one', () => {
  assert.equal(guideFor('memberConsole')?.en, 'Member management');
  assert.equal(guideFor('nope'), undefined);
});

test('a section name follows the language of the answer, not the interface', () => {
  // The audit on 23 December: an English question asked on an Arabic screen was answered in English
  // with the Arabic name inside the sentence - «To add a new member, please use the
  // "إدارة الأعضاء والحضور" section» - which points an English reader at a label that is not on
  // their screen.
  const section = guideFor('memberConsole');
  const englishWithArabicName = `To add a new member, please use the "${section.ar}" section`;
  const fixed = replaceSectionIds(englishWithArabicName, 'ar');
  assert.ok(!fixed.includes(section.ar), 'the Arabic name is gone from an English answer');
  assert.ok(fixed.includes(section.en), 'and the English name is there instead');
  assert.equal(fixed, `To add a new member, please use the "${section.en}" section`);
  // The reverse: an Arabic answer on an English interface keeps the Arabic name.
  const arabicWithEnglishName = `افتح قسم "${section.en}" من القائمة اللي على الشمال وضيف العضو الجديد`;
  const arFixed = replaceSectionIds(arabicWithEnglishName, 'en');
  assert.ok(arFixed.includes(section.ar), 'an Arabic answer names the screen in Arabic');
  assert.ok(!arFixed.includes(section.en), 'and does not leave the English name inside it');
  // An answer with no letters at all falls back to the interface language instead of guessing.
  assert.equal(replaceSectionIds('memberConsole', 'en'), 'Member management');
});

test('the prompt gives the model both names, so it can pick the one that matches the answer', () => {
  const text = guideText('en');
  for (const section of GUIDE_SECTIONS) {
    assert.ok(text.includes(section.ar), `the Arabic name of ${section.id} is in the prompt`);
    assert.ok(text.includes(section.en), `the English name of ${section.id} is in the prompt`);
  }
  assert.match(text, /The section name follows the language of your answer/);
});

test('a how-to question can be answered with steps, and every step names a real control', () => {
  // The audit on 23 December: asked «إزاي أضيف عضو جديد؟» the assistant said to open the members
  // screen and named no button. The steps below were read off the live console on the same day by
  // registering a member, so the labels are the ones on the screen, not invented ones.
  const section = guideFor('memberConsole');
  assert.ok(section?.stepsAr?.length, 'the member console has steps in Arabic');
  assert.ok(section?.stepsEn?.length, 'and in English');
  assert.equal(section.stepsAr.length, section.stepsEn.length, 'the two languages carry the same number of steps');
  assert.ok(section.stepsAr.some(step => step.includes('إضافة عضو جديد')), 'the add-member button is named');
  assert.ok(section.stepsAr.some(step => step.includes('حفظ بيانات العضو والاشتراك')), 'and the save button');
  // Every section that has steps has them in both languages, and every step is a real sentence.
  for (const s of GUIDE_SECTIONS) {
    if (!s.stepsAr && !s.stepsEn) continue;
    assert.ok(s.stepsAr?.length && s.stepsEn?.length, `${s.id} carries steps in both languages`);
    for (const step of [...s.stepsAr, ...s.stepsEn]) assert.ok(step.trim().length > 10, `${s.id} has no empty step`);
  }
  // The steps reach the prompt, numbered, for the screen being asked about.
  assert.match(guideText('ar', {section: 'memberConsole'}), /الخطوات: 1\) /);
  assert.match(guideText('en', {section: 'memberConsole'}), /steps: 1\) /);
});

test('the prompt tells the model to answer a how-to with steps and never to invent one', () => {
  const source = readFileSync(new URL('../app/lib/assistant.ts', import.meta.url), 'utf8');
  assert.match(source, /3b\) When the question asks how to do something/, 'the how-to rule is in the prompt');
  assert.match(source, /never build a step out of a guess/, 'and it forbids a guessed step');
});

test('the attendance steps name the controls that are actually on that screen', () => {
  const section = GUIDE_SECTIONS.find((s) => s.id === 'attendance');
  assert.ok(section?.stepsAr?.length, 'attendance has steps in Arabic');
  assert.equal(section.stepsAr.length, section.stepsEn.length, 'the two languages carry the same number of steps');
  assert.ok(section.stepsAr.some((step) => step.includes('تسجيل حضور')), 'the check-in button is named');
  assert.ok(section.stepsAr.some((step) => step.includes('تأكيد وحفظ')), 'the save button is named');
  assert.ok(section.stepsAr.some((step) => step.includes('تسجيل المغادرة')), 'the check-out control is named');
  // Every control a step names has to exist in the screen's own source, not only in the guide.
  const picker = readFileSync(new URL('../app/checkin-picker.tsx', import.meta.url), 'utf8');
  assert.ok(picker.includes('ابحث عن العضو'), 'the member search the steps name is on the picker');
  assert.ok(source.includes('تأكيد وحفظ'), 'and the save button is on the screen');
  assert.ok(source.includes('تسجيل المغادرة'), 'and the check-out control is on the panel');
});

test('no section carries steps in one language only', () => {
  for (const section of GUIDE_SECTIONS) {
    const ar = section.stepsAr?.length ?? 0;
    const en = section.stepsEn?.length ?? 0;
    assert.equal(ar, en, `${section.id}: ${ar} Arabic steps against ${en} English`);
  }
});

test('the passes and reports steps name controls that exist in their own files', () => {
  const cards = readFileSync(new URL('../app/cards.tsx', import.meta.url), 'utf8');
  const reports = readFileSync(new URL('../app/reports-page.tsx', import.meta.url), 'utf8');
  const stepsOf = (id) => GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];

  const passSteps = stepsOf('cards');
  assert.ok(passSteps.length, 'the passes section has steps');
  for (const label of ['كارت فردي', 'طباعة كروت بالجملة', 'إنشاء QR وباركود', 'طباعة الكارت', 'إعادة إصدار الكارت', 'إلغاء الكارت']) {
    assert.ok(passSteps.some((step) => step.includes(label)), `a step names «${label}»`);
    assert.ok(cards.includes(label), `and «${label}» is in app/cards.tsx`);
  }

  const reportSteps = stepsOf('reports');
  assert.ok(reportSteps.length, 'the reports section has steps');
  for (const label of ['اختر الفترة', 'تصدير CSV', 'التقرير الشامل / حفظ PDF', 'الإجمالي المعتمد', 'خيارات التقرير الشامل', 'ملف Excel شامل بكل التفاصيل']) {
    assert.ok(reports.includes(label), `«${label}» is in app/reports-page.tsx`);
  }
  // Two labels the steps quote verbatim have to be named in a step as well.
  for (const label of ['تصدير CSV', 'التقرير الشامل / حفظ PDF']) {
    assert.ok(reportSteps.some((step) => step.includes(label)), `a step names «${label}»`);
  }
});

test('the classes and cash desk steps name controls that exist in their own files', () => {
  const files = {
    classes: readFileSync(new URL('../app/classes-calendar.tsx', import.meta.url), 'utf8'),
    book: readFileSync(new URL('../app/finance-book-page.tsx', import.meta.url), 'utf8'),
  };
  const expected = {
    classes: ['حصة جديدة / متكررة', 'الحجوزات والانتظار', 'تعديل السعر والمدة', 'إلغاء الحصة', 'الأسبوع السابق'],
    book: ['فتح شيفت', 'إقفال وتسليم الشيفت', 'تأكيد الإقفال', 'إضافة مصروف', 'الفترات المقفولة', 'فواتير الشراء'],
  };
  for (const [id, labels] of Object.entries(expected)) {
    const steps = GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];
    assert.ok(steps.length, `${id} has steps`);
    for (const label of labels) {
      assert.ok(files[id].includes(label), `${id}: «${label}» is in the screen's file`);
      assert.ok(steps.some((step) => step.includes(label)), `${id}: a step names «${label}»`);
    }
  }
});

test('the users and training steps name controls that exist in their own files', () => {
  const files = {
    users: readFileSync(new URL('../app/team-page.tsx', import.meta.url), 'utf8'),
    training: readFileSync(new URL('../app/training-page.tsx', import.meta.url), 'utf8'),
  };
  const expected = {
    users: ['دعوة موظف جديد', 'إضافة مستخدم بدعوة', 'إنشاء كود صالح 24 ساعة ولمرة واحدة', 'الفروع المسموحة', 'معنى الصلاحيات', 'إلغاء الوصول', 'إعادة الوصول بالصلاحيات المحددة', 'سجل الصلاحيات'],
    training: ['إنشاء برنامج مخصص', 'ربط البرنامج بعضو', 'اعتماد برنامج العضو', 'إنهاء برنامج العضو', 'إظهار السجل', 'عرض للطباعة'],
  };
  for (const [id, labels] of Object.entries(expected)) {
    const steps = GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];
    assert.ok(steps.length, `${id} has steps`);
    for (const label of labels) {
      assert.ok(files[id].includes(label), `${id}: «${label}» is in the screen's file`);
      assert.ok(steps.some((step) => step.includes(label)), `${id}: a step names «${label}»`);
    }
  }
});

test('the coach and shift steps name controls that exist in their own files', () => {
  const files = {
    coaches: readFileSync(new URL('../app/coaches-page.tsx', import.meta.url), 'utf8'),
    shifts: readFileSync(new URL('../app/shifts-page.tsx', import.meta.url), 'utf8'),
  };
  const expected = {
    coaches: ['مدرب جديد', 'حفظ المدرب', 'تأكيد الاشتراك والفاتورة', 'تسجيل تسوية مدفوعة', 'حسابات المدربين والتسويات', 'إنشاء أو تعديل البرنامج التدريبي'],
    shifts: ['شيفت جديد', 'حفظ الشيفت', 'ربط الأعضاء بالشيفت', 'بدون شيفت', 'توزيع الأعضاء'],
  };
  for (const [id, labels] of Object.entries(expected)) {
    const steps = GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];
    assert.ok(steps.length, `${id} has steps`);
    for (const label of labels) {
      assert.ok(files[id].includes(label), `${id}: «${label}» is in the screen's file`);
      assert.ok(steps.some((step) => step.includes(label)), `${id}: a step names «${label}»`);
    }
  }
});

test('the collections and follow-up steps name controls that exist in their sources', () => {
  const files = {
    finance: readFileSync(new URL('../app/reports-page.tsx', import.meta.url), 'utf8'),
    pulse: source,
  };
  const expected = {
    finance: ['تسجيل تحصيل', 'اختر الفترة', 'فواتير عليها رصيد', 'عرض وتحصيل', 'الإجمالي المعتمد', 'تصدير CSV'],
    pulse: ['تحليل الآن', 'إتمام المراجعة', 'كل السجل', 'الدليل وتاريخ التقييم', 'غياب يستحق المتابعة'],
  };
  for (const [id, labels] of Object.entries(expected)) {
    const steps = GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];
    assert.ok(steps.length, `${id} has steps`);
    for (const label of labels) {
      assert.ok(files[id].includes(label), `${id}: «${label}» is in the screen's source`);
      assert.ok(steps.some((step) => step.includes(label)), `${id}: a step names «${label}»`);
    }
  }
});

test('the competition and store steps name controls that exist in their own files', () => {
  const files = {
    competitions: readFileSync(new URL('../app/competitions-page.tsx', import.meta.url), 'utf8'),
    shop: readFileSync(new URL('../app/shop-page.tsx', import.meta.url), 'utf8'),
  };
  const expected = {
    competitions: ['إضافة بطولة', 'تسجيل إنجاز', 'حفظ الإنجاز', 'إعادة تفعيل', 'اسم البطولة'],
    shop: ['إضافة منتج', 'حفظ المنتج', 'استلام دفعة', 'إضافة للسلة', 'تحصيل وإصدار فاتورة', 'إلغاء كامل', 'إشعار دائن'],
  };
  for (const [id, labels] of Object.entries(expected)) {
    const steps = GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];
    assert.ok(steps.length, `${id} has steps`);
    for (const label of labels) {
      assert.ok(files[id].includes(label), `${id}: «${label}» is in the screen's file`);
      assert.ok(steps.some((step) => step.includes(label)), `${id}: a step names «${label}»`);
    }
  }
});

test('the staff and follow-up steps name controls that exist in their own files', () => {
  const files = {
    hr: readFileSync(new URL('../app/hr-page.tsx', import.meta.url), 'utf8'),
    engagement: readFileSync(new URL('../app/engagement-page.tsx', import.meta.url), 'utf8'),
  };
  const expected = {
    hr: ['إضافة موظف/مدرب وعقد', 'حفظ الملف', 'تسجيل حضور', 'تسجيل انصراف', 'الرواتب والتسويات', 'أساسي شهري'],
    engagement: ['إدارة موافقة SMS', 'حفظ الموافقة', 'متابعة التجديد', 'بحث سريع في شاشة الفرع', 'موافق على SMS'],
  };
  for (const [id, labels] of Object.entries(expected)) {
    const steps = GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];
    assert.ok(steps.length, `${id} has steps`);
    for (const label of labels) {
      assert.ok(files[id].includes(label), `${id}: «${label}» is in the screen's file`);
      assert.ok(steps.some((step) => step.includes(label)), `${id}: a step names «${label}»`);
    }
  }
});

test('the member-messages steps name controls that exist in their own file', () => {
  const file = readFileSync(new URL('../app/community-page.tsx', import.meta.url), 'utf8');
  const steps = GUIDE_SECTIONS.find((s) => s.id === 'community')?.stepsAr ?? [];
  assert.ok(steps.length, 'community has steps');
  for (const label of ['غير مقروء', 'بانتظار الرد', 'بدء محادثة جديدة', 'حفظ الرد للعضو', 'إغلاق المحادثة', 'إعلانات النادي']) {
    assert.ok(file.includes(label), `«${label}» is in app/community-page.tsx`);
    assert.ok(steps.some((step) => step.includes(label)), `a step names «${label}»`);
  }
});

test('the start-here and activity steps name controls that exist in their own files', () => {
  const files = {
    overview: readFileSync(new URL('../app/club-board.tsx', import.meta.url), 'utf8'),
    activity: readFileSync(new URL('../app/activity-log.tsx', import.meta.url), 'utf8'),
  };
  const expected = {
    overview: ['نظرة عامة على النادي', 'تسجيل حضور سريع', 'إضافة عضو جديد', 'داخل النادي الآن', 'الخزنة والإيرادات اليومية', 'مستحقات معلقة', 'الحاضرون الآن', 'جدول الحصص المتبقية اليوم', 'تنبيهات تحتاج متابعة', 'مش متاح لدورك'],
    activity: ['عرض أحداث أقدم', 'سجل تشغيلي محفوظ'],
  };
  for (const [id, labels] of Object.entries(expected)) {
    const steps = GUIDE_SECTIONS.find((s) => s.id === id)?.stepsAr ?? [];
    assert.ok(steps.length, `${id} has steps`);
    for (const label of labels) {
      assert.ok(files[id].includes(label), `${id}: «${label}» is in the screen's file`);
    }
    for (const label of labels.slice(0, 3)) {
      assert.ok(steps.some((step) => step.includes(label)), `${id}: a step names «${label}»`);
    }
  }
});

test('the voice-call steps name controls that exist in the announcements screen', () => {
  const file = readFileSync(new URL('../app/announcements.tsx', import.meta.url), 'utf8');
  const steps = GUIDE_SECTIONS.find((s) => s.id === 'announcements')?.stepsAr ?? [];
  assert.ok(steps.length, 'announcements has steps');
  for (const label of ['إضافة نداء جديد', 'اسم النداء', 'ملف النداء الصوتي الأساسي', 'حفظ وجدولة النداء', 'تجربة التسلسل كاملًا', 'تفعيل الصوت التلقائي للنداءات', 'سجل تشغيل النداءات', 'الحد الأقصى: 30.0 ثانية']) {
    assert.ok(file.includes(label), `«${label}» is in app/announcements.tsx`);
    assert.ok(steps.some((step) => step.includes(label)), `a step names «${label}»`);
  }
});

test('the music steps name controls that exist in the music room', () => {
  const file = readFileSync(new URL('../app/music-room.tsx', import.meta.url), 'utf8');
  const steps = GUIDE_SECTIONS.find((s) => s.id === 'music')?.stepsAr ?? [];
  assert.ok(steps.length, 'music has steps');
  for (const label of ['مكتبة الموسيقى', 'قوائم المنصات', 'اسم القائمة', 'رابط المنصة', 'حفظ وفتح المنصة', 'المشغل المحلي', 'مستوى الصوت الفعلي', 'إيقاف الكل']) {
    assert.ok(file.includes(label), `«${label}» is in app/music-room.tsx`);
    assert.ok(steps.some((step) => step.includes(label)), `a step names «${label}»`);
  }
});

test('every section in the guide now carries steps in both languages', () => {
  for (const section of GUIDE_SECTIONS) {
    assert.ok((section.stepsAr ?? []).length > 0, `${section.id} has Arabic steps`);
    assert.ok((section.stepsEn ?? []).length > 0, `${section.id} has English steps`);
  }
});

test('the import steps name controls that exist in the import screens', () => {
  const backup = readFileSync(new URL('../app/backup-panel.tsx', import.meta.url), 'utf8');
  const legacy = readFileSync(new URL('../app/legacy-import.tsx', import.meta.url), 'utf8');
  const steps = GUIDE_SECTIONS.find((s) => s.id === 'import')?.stepsAr ?? [];
  assert.ok(steps.length, 'import has steps');
  for (const label of ['تنزيل نسخة احتياطية كاملة', 'استعادة النسخة']) {
    assert.ok(backup.includes(label), `«${label}» is in app/backup-panel.tsx`);
    assert.ok(steps.some((step) => step.includes(label)), `a step names «${label}»`);
  }
  for (const label of ['نوع البيانات', 'معرّف المصدر', 'معاينة أول 10 سجلات', 'حفظ الاستيراد']) {
    assert.ok(legacy.includes(label), `«${label}» is in app/legacy-import.tsx`);
    assert.ok(steps.some((step) => step.includes(label)), `a step names «${label}»`);
  }
});

test('the settings steps name controls that exist in the settings screen', () => {
  const file = readFileSync(new URL('../app/club-settings.tsx', import.meta.url), 'utf8');
  const steps = GUIDE_SECTIONS.find((s) => s.id === 'settings')?.stepsAr ?? [];
  assert.ok(steps.length, 'settings has steps');
  for (const label of ['تعديل الاسم والشعار', 'اسم النادي', 'حفظ التغييرات', 'المنطقة الزمنية', 'فرع جديد', 'حفظ إعدادات الدفع']) {
    assert.ok(file.includes(label), `«${label}» is in app/club-settings.tsx`);
    assert.ok(steps.some((step) => step.includes(label)), `a step names «${label}»`);
  }
});

test('the assistant prompt stays inside the size budget we chose', () => {
  // guideText goes into every assistant request on a free model with a quota. Carrying every
  // section's steps cost 16,661 characters (Arabic) and 24,066 (English) on 23 December; scoping
  // them to the current screen and the screens a question names brought that back to the numbers
  // asserted below, with room for a section or three more.
  const bare = {ar: guideText('ar'), en: guideText('en')};
  assert.ok(bare.ar.length <= 6000, `Arabic guide with no section is ${bare.ar.length} characters`);
  assert.ok(bare.en.length <= 8000, `English guide with no section is ${bare.en.length} characters`);
  const scoped = {
    ar: guideText('ar', {section: 'attendance', question: 'عايز أطبع كارت'}),
    en: guideText('en', {section: 'overview', question: 'how do I print a member pass'}),
  };
  assert.ok(scoped.ar.length <= 8000, `Arabic guide with two sections is ${scoped.ar.length} characters`);
  assert.ok(scoped.en.length <= 11000, `English guide with two sections is ${scoped.en.length} characters`);
});

test('a question with no section and no named screen carries no steps at all', () => {
  const ar = guideText('ar');
  const en = guideText('en');
  assert.doesNotMatch(ar, /الخطوات: 1\)/);
  assert.doesNotMatch(en, /steps: 1\)/);
  // The rule that replaces the missing steps: say what the section does, name the screen, invent nothing.
  const assistant = readFileSync(new URL('../app/lib/assistant.ts', import.meta.url), 'utf8');
  assert.match(assistant, /7أ\) لو السؤال مش بيسمّي قسم/);
  assert.match(assistant, /7a\) If the question names no section/);
  assert.match(assistant, /متألّفش خطوات من عندك/);
  assert.match(assistant, /never invent steps/);
});

test('the steps reach the prompt only for the current screen and the screens the question names', () => {
  const ar = guideText('ar', {section: 'attendance', question: 'عايز أطبع كارت'});
  assert.match(ar, /الخطوات: 1\)/, 'steps are in the prompt');
  const attendanceStep = GUIDE_SECTIONS.find((s) => s.id === 'attendance').stepsAr[1];
  const cardsStep = GUIDE_SECTIONS.find((s) => s.id === 'cards').stepsAr[1];
  const hrStep = GUIDE_SECTIONS.find((s) => s.id === 'hr').stepsAr[1];
  assert.ok(ar.includes(attendanceStep), 'the current screen keeps its steps');
  assert.ok(ar.includes(cardsStep), 'the screen the question names gets its steps');
  assert.ok(!ar.includes(hrStep), 'a screen nobody asked about carries no steps');
  assert.ok(ar.includes('رواتب'), 'but its name and purpose are still in the prompt');
});

test('the everyday ways a person asks for a screen reach that screen', () => {
  const cases = [
    ['عايز أطبع كارت', 'cards'],
    ['ازاي اسجل حضور عضو', 'attendance'],
    ['عايز أحصّل مديونية', 'finance'],
    ['عايز أضيف موظف جديد', 'hr'],
    ['إزاي أستورد أعضاء من إكسل', 'import'],
    ['عايز أقفل الشيفت', 'book'],
    ['ازاي أضيف حصة جديدة', 'classes'],
    ['عايز أشغل قائمة موسيقى', 'music'],
    ['إزاي أبعت نداء صوتي', 'announcements'],
    ['عايز أغيّر اسم النادي', 'settings'],
    ['إزاي أضيف مدرب خارجي', 'coaches'],
    ['عايز أعمل بطولة', 'competitions'],
    ['ازاي أبعت رسالة لعضو', 'community'],
    ['عايز أعمل تقرير', 'reports'],
    ['ازاي أجمّد اشتراك', 'operations'],
    ['عايز أبيعه منتج من المتجر', 'shop'],
    ['how do I print a member pass', 'cards'],
    ['how do I close the month', 'book'],
    ['how do I record an expense', 'book'],
    ['how do I freeze a membership', 'operations'],
  ];
  for (const [question, expected] of cases) {
    assert.ok(sectionsNamedBy(question).includes(expected), `"${question}" should reach ${expected}, got ${sectionsNamedBy(question).join(',') || 'nothing'}`);
  }
});

test('the matcher never returns more than three screens, and nothing for a question with no words', () => {
  assert.ok(sectionsNamedBy('كارت حضور موظف تقرير متجر حصة').length <= 3);
  assert.deepEqual(sectionsNamedBy('؟'), []);
  assert.deepEqual(sectionsNamedBy(''), []);
});
