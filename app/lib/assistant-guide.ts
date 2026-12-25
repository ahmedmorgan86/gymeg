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
  /**
   * The steps a person actually takes, in order, naming the control they press. Only filled where
   * the labels were read off the screen or out of the code: a step that names a button which does
   * not exist is worse than no step at all, so a section without verified steps stays without them
   * and the prompt says to name the screen and stop rather than invent one (audit, 23 December 2026).
   */
  stepsAr?: string[];
  stepsEn?: string[];
};

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'overview',
    ar: 'ابدأ يومك',
    en: 'Start here',
    doesAr: 'الشاشة الأولى بعد الدخول: ملخص اليوم من حضور واشتراكات مستحقة وتنبيهات، مع اختصارات لما يحتاج انتباهك.',
    doesEn: 'The first screen after sign in: today at a glance, attendance, expiring memberships and alerts, with shortcuts to what needs attention.',
    tasksAr: ['معرفة ما يحتاج انتباهك اليوم', 'الوصول السريع لباقي الأقسام', 'تسجيل عضو من أول شاشة'],
    tasksEn: ['see what needs attention today', 'jump quickly to other sections', 'add a member from the first screen'],
    // Labels read out of app/club-board.tsx and the «تشغيل النادي اليوم» heading in app/workspace.tsx.
    stepsAr: [
      '«ابدأ يومك» هي أول شاشة بعد الدخول، والعنوان فيها «تشغيل النادي اليوم»: الفرع اللي انت واقف عليه في نظرة واحدة.',
      'فوق في «النوارة في النادي» زرارين: «تسجيل حضور سريع» و«إضافة عضو جديد» — بيوصلوك للشغل من غير ما تدور في القائمة.',
      'تحتهم ستة كروت: «داخل النادي الآن»، «الخزنة والإيرادات اليومية»، «مستحقات معلقة» وجنبها «تحصيل»، «الحاضرون الآن»، «جدول الحصص المتبقية اليوم»، و«تنبيهات تحتاج متابعة» (وفيها «تجديد لم يُفعّل» و«ينتهي خلال 48 ساعة» و«غائب 3 أسابيع»).',
      'الكارت اللي دورك مش مسموح بيه بيكتب «مش متاح لدورك» بدل الرقم — يعني الاستقبال من غير صلاحية فلوس والمدرب مش بيشوفوا الأرقام المالية.',
      // 24 December 2026: read off the live screen at 390 with a reception account. The owner board
      // above is not what a reception account sees, and a guide that sends it to buttons it does not
      // have is worse than no guide.
      // 24 December 2026: walked on gymeg.com with a reception account. The first screen after
      // signing in is «إدارة الأعضاء والحضور», not this one, and its own section says so.
      'لو انت موظف استقبال: أول شاشة بعد الدخول مش «ابدأ يومك» — هي «إدارة الأعضاء والحضور». و«ابدأ يومك» بتوصلها من «اللوحات» في القائمة الجانبية.',
      'وفي «ابدأ يومك» عند الاستقبال: «تسجيل حضور سريع» و«إضافة عضو جديد» بيظهروا حسب صلاحية الحساب — الحساب اللي معندوش الصلاحية مش بيشوف الزرار، وبيقرا تحته سطر بيقول إيه الناقص ومين يفعّله. وفوق بانر «عرض فقط — التعديل للأدمن وصاحب النادي.». الكروت الستة بتظهر، بس «الخزنة والإيرادات اليومية» و«مستحقات معلقة» بيكتبوا «مش متاح لدورك» لحد ما المالك يديك صلاحية، ومفيش تلات حلقات تحت الكروت.',
      'وتحت الكروت «مساحة الموظف» وجنبها «موظف استقبال — عرض فقط»، وتحتها «حسابك يعرض البيانات فقط. اطلب من المالك أو المدير تسجيل الحضور أو التحصيل.»، وبعدها «ماذا تريد أن تفعل؟» وفيها «البحث عن عضو» و«جدول الحصص» بس، ثم «ملف العضو في مكان واحد» («ابحث بالاسم أو الهاتف أو رقم الكارت») و«تجديدات تحتاج متابعة» و«ملخص اليوم».',
      'تحت الكروت تلات حلقات: «حلقة التحصيل» و«حلقة الحضور» و«حلقة التجديدات»، وكل واحدة بتقارن بالشهر اللي فات وبتقول نسبة «من الهدف» — وعندما لا توجد بيانات قديمة بتكتب «لا تحصيل الشهر الماضي للمقارنة».',
    ],
    stepsEn: [
      '«ابدأ يومك» (Start here) is the first screen after signing in, headed «تشغيل النادي اليوم» (Your club today): the branch you are standing on, at a glance.',
      'At the top, «النوارة في النادي» (The club at a glance) carries two buttons: «تسجيل حضور سريع» (Quick check-in) and «إضافة عضو جديد» (Add a member), so the work is one press away.',
      'Below them are six cards: «داخل النادي الآن» (In the club now), «الخزنة والإيرادات اليومية» (The cash desk today), «مستحقات معلقة» (Outstanding dues) with «تحصيل» (Collect) beside it, «الحاضرون الآن» (Inside right now), «جدول الحصص المتبقية اليوم» (Classes left today), and «تنبيهات تحتاج متابعة» (Needs attention: «تجديد لم يُفعّل» a renewal not activated, «ينتهي خلال 48 ساعة» ending within 48 hours, «غائب 3 أسابيع» absent 3 weeks).',
      'A card your role may not see says «مش متاح لدورك» (not available for your role) instead of the number: reception without the money grant and coaches see no money figures.',
      'For a reception account the first screen after signing in is not this one: it is «إدارة الأعضاء والحضور» (Member management). «ابدأ يومك» is reached from «اللوحات» (Dashboards) in the sidebar.',
      'On reception «تسجيل حضور سريع» and «إضافة عضو جديد» need the account permission; without it they are not drawn. A banner reads «عرض فقط — التعديل للأدمن وصاحب النادي.». The six cards show, but «الخزنة والإيرادات اليومية» and «مستحقات معلقة» read «مش متاح لدورك» until the owner grants it, and the three rings are absent.',
      'Under the cards sit «مساحة الموظف» with «موظف استقبال — عرض فقط», then «حسابك يعرض البيانات فقط. اطلب من المالك أو المدير تسجيل الحضور أو التحصيل.», then «ماذا تريد أن تفعل؟» with only «البحث عن عضو» and «جدول الحصص», then «ملف العضو في مكان واحد», «تجديدات تحتاج متابعة» and «ملخص اليوم».',
      'Under the cards sit three rings: «حلقة التحصيل», «حلقة الحضور» و«حلقة التجديدات», each compared with last month and showing how far «من الهدف» it is; with no earlier data it says «لا تحصيل الشهر الماضي للمقارنة».',
    ],
  },
  {
    id: 'memberConsole',
    ar: 'إدارة الأعضاء والحضور',
    en: 'Member management',
    doesAr: 'أول شاشة بعد الدخول: عدّادات الأعضاء والحضور، ومسح الكارت لتسجيل الحضور، والبحث عن عضو وفتح ملفه الكامل.',
    doesEn: 'The first screen after signing in: the member and attendance counters, the card scan for check-in, and the search that opens a full member profile.',
    tasksAr: ['معرفة عدد الأعضاء وحالتهم', 'فتح ملف عضو من الشاشة', 'تسجيل حضور بالكارت'],
    tasksEn: ['see how many members there are and what state they are in', 'open a member profile from the screen', 'check a member in with the card'],
    // 24 December 2026: walked on gymeg.com with a reception account, label by label. The old
    // steps sent reception to «إضافة عضو جديد» and to the search box for a check-in; the live
    // screen answers the first with «الإجراء ده مش مسموح لدورك في النادي» and checks in from the
    // barcode field, not the search box.
    stepsAr: [
      '«إدارة الأعضاء والحضور» هي أول شاشة بعد الدخول، وعنوانها «الإدارة الشاملة للأعضاء والحضور»، وتحتها اسم الفرع و«شامل التجريبي · بدون المؤرشف».',
      'فوق أربع عدّادات بتفلتر الجدول لما تدوس عليها: «إجمالي الأعضاء غير المؤرشفين» و«الموجودون الآن» و«المنتهية / غير المتاحة» و«قريب من الانتهاء». وجنبهم «حالة الأجهزة»، ولو الفحص مش مسموح لدورك بتكتب «الفحص يتطلب صلاحية المالك».',
      'تحتهم شريط المسح: خانة «قارئ الباركود السريع» مكتوب فيها «امسح الكارت أو اكتب الرقم»، وجنبها زرار «تسجيل الحضور» اللي بيفضل مقفول لحد ما تكتب رقم أو تمسح كارت.',
      'وفي «البحث والإجراءات»: خانة «بحث شامل عن الأعضاء»، وزرار «إضافة عضو جديد» و«تحديث البيانات» و«تصدير» و«فلاتر متقدمة». والشرائح السريعة «الكل» و«الموجودون الآن» و«المنتهية» و«قرب الانتهاء»، والفلاتر المتقدمة فيها كمان «السارية» و«أكثر من 90 دقيقة» و«الأعضاء الجدد» و«المؤرشفون».',
      'الجدول أعمدته «العضو» و«الباركود» و«آخر زيارة» و«الاشتراك حتى» و«الحالة» و«إجراءات»، وفوقه تابين «جميع الأعضاء» و«الموجودون الآن». وزرار «عرض التفاصيل» في كل صف بيفتح «ملف العضو الكامل»: «ملخص العضوية» و«تطبيق الموبايل والـ PIN» و«تجديد الاشتراك» و«الكروت والباركود» و«سجل الحضور» و«تعديل البيانات» و«فترات الاشتراك»، وجنبه «تسجيل حضور» و«المزيد من الإجراءات».',
      'ولو انت المالك أو المدير: «إضافة عضو جديد» بيفتح فورم الاسم والهاتف والباقة، و«حفظ بيانات العضو والاشتراك» بيسجّل العضوية ويطلع رقم العضوية والباركود والرقم السري المؤقت.',
      'لو حسابك استقبال: فوق الشاشة «عرض فقط — التعديل للأدمن وصاحب النادي.». الإجراء اللي معندكش صلاحيته مش بيظهر كزرار، ولو ناديته بطريقة تانية الشاشة بترد «الإجراء ده مش مسموح لدورك في النادي». الحفظ والتجديد والتحصيل محتاجين صلاحية من المالك — اسأل صاحب النادي لو شغلك محتاجها.',
    ],
    stepsEn: [
      '«إدارة الأعضاء والحضور» (Member management) is the first screen after signing in, headed «الإدارة الشاملة للأعضاء والحضور», with the branch name under it.',
      'Four counters at the top filter the table: «إجمالي الأعضاء غير المؤرشفين» (all), «الموجودون الآن» (inside now), «المنتهية / غير المتاحة» (expired) and «قريب من الانتهاء» (ending soon). Beside them «حالة الأجهزة», reading «الفحص يتطلب صلاحية المالك» when the role may not check.',
      'Below is the scan bar: «قارئ الباركود السريع» (quick barcode) reading «امسح الكارت أو اكتب الرقم», with «تسجيل الحضور» (Check in) beside it, disabled until a number is typed or a card scanned.',
      '«البحث والإجراءات» carries the «بحث شامل عن الأعضاء» box and the buttons «إضافة عضو جديد», «تحديث البيانات», «تصدير» و«فلاتر متقدمة». The quick chips are «الكل», «الموجودون الآن», «المنتهية» و«قرب الانتهاء»; the advanced filters add «السارية», «أكثر من 90 دقيقة», «الأعضاء الجدد» و«المؤرشفون».',
      'The table columns are «العضو», «الباركود», «آخر زيارة», «الاشتراك حتى», «الحالة» and «إجراءات», under two tabs: «جميع الأعضاء» and «الموجودون الآن». «عرض التفاصيل» opens «ملف العضو الكامل»: «ملخص العضوية», «تطبيق الموبايل والـ PIN», «تجديد الاشتراك», «الكروت والباركود», «سجل الحضور», «تعديل البيانات» و«فترات الاشتراك», with «تسجيل حضور» و«المزيد من الإجراءات» beside them.',
      'Owner or manager: «إضافة عضو جديد» (Add new member) opens the name, phone and package form, and «حفظ بيانات العضو والاشتراك» (Save member and subscription) records it and returns the membership number, barcode and temporary PIN.',
      'On a reception account the screen carries «عرض فقط — التعديل للأدمن وصاحب النادي.». An action your account has no permission for is not drawn as a button, and if it is reached another way the screen answers «الإجراء ده مش مسموح لدورك في النادي». Saving, renewing and collecting need a permission from the owner — ask the club owner when the work needs it.',
    ],
  },
  {
    id: 'operations',
    ar: 'الاشتراكات والمستحقات',
    en: 'Memberships & balances',
    doesAr: 'خطط الاشتراك وأسعارها، والمستحقات المتأخرة على الأعضاء، وتحصيلها.',
    doesEn: 'Membership plans and prices, overdue balances and collecting them.',
    tasksAr: ['تعديل سعر خطة', 'معرفة المتأخرات', 'تحصيل مستحق'],
    tasksEn: ['change a plan price', 'see overdue balances', 'collect a balance'],
    stepsAr: [
      'افتح «الاشتراكات والمستحقات» من القائمة الجانبية.',
      'تحصيل مستحق: افتح تبويب «المستحقات»، ولاقي العضو في الجدول.',
      'اضغط «عرض / تحصيل / إيصال» في آخر صف العضو، وسجّل المبلغ من اللوحة اللي بتفتح.',
    ],
    stepsEn: [
      'Open «Memberships & balances» from the sidebar.',
      'To collect a balance: open the «المستحقات» (Dues) tab and find the member in the table.',
      'Press «عرض / تحصيل / إيصال» (View / collect / receipt) at the end of that member\'s row, then record the amount in the panel that opens.',
    ],
  },

  {
    id: 'attendance',
    ar: 'الحضور',
    en: 'Attendance',
    doesAr: 'سجل الحضور والانصراف، والمتواجدون الآن داخل النادي.',
    doesEn: 'Check-in and check-out history, and who is inside the club right now.',
    tasksAr: ['معرفة المتواجدين الآن', 'مراجعة حضور يوم معين', 'تسجيل حضور عضو'],
    tasksEn: ['see who is inside now', 'review a day of attendance', 'check a member in'],
    // Labels read out of app/workspace.tsx (AttendancePage) and app/checkin-picker.tsx.
    stepsAr: [
      'افتح «الحضور» من القائمة الجانبية.',
      'اضغط «تسجيل حضور» في أعلى الشاشة.',
      'ابحث عن العضو بالاسم أو رقم الموبايل في «ابحث عن العضو» واضغط عليه. بعد ما تختار العضو بس، اللوحة بتوري «حالة العضوية» و«ينتهي» — راجعهم قبل ما تكمل.',
      'اضغط «تأكيد وحفظ». العداد «حضور مسجل اليوم» بيزيد، والعضو بيظهر تحت «المتواجدون داخل النادي حاليًا».',
      'لتسجيل الخروج اضغط «تسجيل المغادرة» جنب اسم العضو في نفس اللوحة.',
      'آخر 100 زيارة في جدول «آخر الزيارات»، وفيه «وقت الحضور» و«وقت المغادرة» و«إجمالي اليوم».',
    ],
    stepsEn: [
      'Open «الحضور» (Attendance) from the sidebar.',
      'Press «تسجيل حضور» (Check in) at the top of the screen.',
      'Find the member by name or phone in «ابحث عن العضو» (Search for the member) and pick them. Only then does the panel show «حالة العضوية» (membership status) and «ينتهي» (ends), so check both before you go on.',
      'Press «تأكيد وحفظ» (Confirm & save). The «حضور مسجل اليوم» counter goes up and the member appears under «المتواجدون داخل النادي حاليًا» (Currently inside the club).',
      'To check someone out, press «تسجيل المغادرة» (Check out) next to their name in that panel.',
      'The last 100 visits are in «آخر الزيارات» (Recent visits), with check-in time, check-out time and the day total.',
    ],
  },
  {
    id: 'cards',
    ar: 'كروت الحضور',
    en: 'Member passes',
    doesAr: 'إنشاء وطباعة كروت الحضور بالباركود أو الكود لكل عضو.',
    doesEn: 'Create and print member passes with barcodes or codes.',
    tasksAr: ['طباعة كارت عضو', 'إصدار كارت جديد', 'تسجيل حضور بالكارت'],
    tasksEn: ['print a member pass', 'issue a new pass', 'check a member in by pass'],
    // Labels read out of app/cards.tsx.
    stepsAr: [
      'افتح «كروت الحضور» من القائمة الجانبية.',
      'كارت واحد: من «كارت فردي» اختر «العضو» في «ابحث عن عضو»، اضغط «إنشاء QR وباركود»، وبعدها «طباعة الكارت».',
      'مجموعة: من «طباعة كروت بالجملة» اضغط «تحديد أول ١٠٠ عضو» أو اختر بنفسك، ثم «إنشاء الكروت الناقصة» للي معندوش كارت، وبعدها «طباعة المحدد».',
      'الكود على الكارت بيشتغل في «تسجيل حضور بالكارت» في نفس الشاشة، أو من الاستقبال عن طريق «فتح شاشة الاستقبال».',
      '«إعادة إصدار الكارت» بيلغي الكود القديم، و«إلغاء الكارت» بيلغيه. الكارت الملغى والاشتراك المنتهي مرفوضين، والحضور مرة واحدة في اليوم.',
    ],
    stepsEn: [
      'Open «كروت الحضور» (Member passes) from the sidebar.',
      'One pass: in «كارت فردي» (Single pass) pick the member under «ابحث عن عضو» (Search for a member), press «إنشاء QR وباركود» (Create QR & barcode), then «طباعة الكارت» (Print the pass).',
      'Many passes: in «طباعة كروت بالجملة» (Bulk printing) press «تحديد أول ١٠٠ عضو» (Select the first 100) or pick your own, then «إنشاء الكروت الناقصة» (Create the missing passes), then «طباعة المحدد» (Print the selected).',
      'The code on the pass works in «تسجيل حضور بالكارت» (Check in by pass) on the same screen, or at reception through «فتح شاشة الاستقبال» (Open the reception screen).',
      '«إعادة إصدار الكارت» (Reissue) cancels the old code, and «إلغاء الكارت» (Cancel the pass) voids it. A cancelled pass and an expired membership are both refused, and a member can be checked in once a day.',
    ],
  },
  {
    id: 'classes',
    ar: 'الحصص والحجوزات',
    en: 'Classes & bookings',
    doesAr: 'جدول الحصص، والسعة، وحجوزات الأعضاء فيها.',
    doesEn: 'The class schedule, capacity and member bookings.',
    tasksAr: ['إضافة حصة', 'معرفة حجوزات حصة', 'تعديل سعر حصة', 'إلغاء حصة'],
    tasksEn: ['add a class', 'see a class booking list', 'change a class price', 'cancel a class'],
    // Labels read out of app/classes-calendar.tsx.
    stepsAr: [
      'افتح «الحصص والحجوزات» من القائمة الجانبية، ولف على الأسبوع بـ «الأسبوع السابق» و«الأسبوع التالي».',
      'ضيف حصة من «حصة جديدة / متكررة».',
      'افتح حصة تلاقي «الحجوزات والانتظار»: المحجوز و«انتظار» و«ملغاة».',
      'غيّر السعر أو المدة من «تعديل السعر والمدة» («سعر الحجز الجديد» و«مدة الحصة بالدقائق») واضغط «حفظ». الفواتير القديمة مش بتتغير.',
      '«إلغاء الحصة» بتلغي الحصة كلها. قائمة الانتظار بتتحول لحجز لو مكان فضي والاشتراك ما زال صالحًا.',
    ],
    stepsEn: [
      'Open «الحصص والحجوزات» (Classes & bookings) from the sidebar, and move weeks with «الأسبوع السابق» (Previous week) and «الأسبوع التالي» (Next week).',
      'Add one with «حصة جديدة / متكررة» (New / recurring class).',
      'Open a class to see «الحجوزات والانتظار» (Bookings & waitlist): booked, «انتظار» (waiting) and «ملغاة» (cancelled).',
      'Change the price or length from «تعديل السعر والمدة» (Edit price & length) with «سعر الحجز الجديد» and «مدة الحصة بالدقائق», then «حفظ» (Save). Past invoices do not change.',
      '«إلغاء الحصة» (Cancel the class) cancels it outright. The waitlist turns into a booking when a place frees up and the membership is still valid.',
    ],
  },
  {
    id: 'training',
    ar: 'برامج التدريب',
    en: 'Training programs',
    doesAr: 'برامج تدريب الأعضاء، وتمارينها، وإسنادها لعضو أو مجموعة.',
    doesEn: 'Member training programs, their exercises, and assigning them to a member or group.',
    tasksAr: ['إنشاء برنامج تدريبي', 'إسناد برنامج لعضو', 'إنهاء برنامج عضو'],
    tasksEn: ['create a training program', 'assign a program to a member', 'end a member program'],
    // Labels read out of app/training-page.tsx.
    stepsAr: [
      'افتح «برامج التدريب» من القائمة الجانبية.',
      '«إنشاء برنامج مخصص» أو ابدأ من «قالب جاهز»، وحدد «نوع البرنامج» (كل البرامج / قالب جاهز / برنامج النادي) و«المستوى» و«أيام بالجدول».',
      '«نسخ وتعديل البرنامج» بتعدل على نسخة، و«أرشفة للمشتركين الجدد» بتمنعه على الجدد من غير ما تمس اللي شغالين.',
      '«ربط البرنامج بعضو»: اختر «العضو» و«المدرب المسؤول» و«تاريخ البداية»، واضغط «اعتماد برنامج العضو». البرنامج السابق بيتحفظ في السجل.',
      'تحت «برامج الأعضاء ومتابعة التنفيذ» فيه «النشط فقط» و«إظهار السجل» و«عرض للطباعة». «إنهاء برنامج العضو» بيقفله ومش بيرجع.',
    ],
    stepsEn: [
      'Open «برامج التدريب» (Training programs) from the sidebar.',
      '«إنشاء برنامج مخصص» (Create a custom program) or start from «قالب جاهز» (a ready template), then set «نوع البرنامج» (program type), «المستوى» (level) and «أيام بالجدول» (days on the schedule).',
      '«نسخ وتعديل البرنامج» (Copy & edit) works on a copy, and «أرشفة للمشتركين الجدد» (Archive for new joiners) hides it from new members without touching anyone already on it.',
      '«ربط البرنامج بعضو» (Assign to a member): pick «العضو» (member), «المدرب المسؤول» (responsible coach) and «تاريخ البداية» (start date), then «اعتماد برنامج العضو» (Approve). The previous program is kept in the log.',
      'Under «برامج الأعضاء ومتابعة التنفيذ» (Member programs & follow-up) there is «النشط فقط» (active only), «إظهار السجل» (show the log) and «عرض للطباعة» (print view). «إنهاء برنامج العضو» (End the program) closes it for good.',
    ],
  },
  {
    id: 'coaches',
    ar: 'المدربون الخارجيون',
    en: 'External coaches',
    doesAr: 'المدربون الخارجيون الذين يستخدمون النادي، ومواعيدهم وحسابهم.',
    doesEn: 'External coaches using the club, their schedules and their account.',
    tasksAr: ['إضافة مدرب خارجي', 'مراجعة حساب مدرب', 'تسجيل تسوية مدرب'],
    tasksEn: ['add an external coach', 'review a coach account', 'record a coach settlement'],
    // Labels read out of app/coaches-page.tsx.
    stepsAr: [
      'افتح «المدربون الخارجيون». فيه تابات: «بيانات المدربين» و«العروض والأسعار» و«حسابات المدربين».',
      '«مدرب جديد»: اكتب «الاسم» و«الهاتف» و«ملاحظات التعاقد» واضغط «حفظ المدرب». «إيقاف المدرب» بيوقف الحساب مع حفظ سجلاته.',
      '«إنشاء أو تعديل البرنامج التدريبي» تحدد فيه «المدرب» و«اسم العرض» والسعر والنسبة.',
      '«اشتراك عضو مع مدرب»: اختر «العضو» و«العرض» و«المدفوع الآن»، وبعدها «تأكيد الاشتراك والفاتورة». الاشتراك التدريبي مستقل عن دخول النادي، وباقي المبلغ بيتحصّل من المديونيات.',
      '«حسابات المدربين والتسويات» بتوري «الرصيد المستحق للمدرب»، والتسوية بتتسجل بـ «تسجيل تسوية مدفوعة». النسبة بتتحسب من التحصيل الفعلي بعد استبعاد المدفوعات الملغاة.',
    ],
    stepsEn: [
      'Open «المدربون الخارجيون» (External coaches). The tabs are «بيانات المدربين» (coach details), «العروض والأسعار» (offers & prices) and «حسابات المدربين» (coach accounts).',
      '«مدرب جديد» (New coach): fill «الاسم» (name), «الهاتف» (phone) and «ملاحظات التعاقد» (contract notes), then «حفظ المدرب» (Save). «إيقاف المدرب» (Suspend) stops the account and keeps its records.',
      '«إنشاء أو تعديل البرنامج التدريبي» (Create or edit the coach program) sets the coach, «اسم العرض» (offer name), the price and the percentage.',
      '«اشتراك عضو مع مدرب» (Member subscription with a coach): pick «العضو» (member), «العرض» (offer) and «المدفوع الآن» (paid now), then «تأكيد الاشتراك والفاتورة» (Confirm subscription & invoice). Training is separate from club entry, and the rest is collected from the dues.',
      '«حسابات المدربين والتسويات» (Coach accounts & settlements) shows «الرصيد المستحق للمدرب» (balance owed), and a settlement is recorded with «تسجيل تسوية مدفوعة» (Record a paid settlement). The share is computed from money actually collected, cancelled payments excluded.',
    ],
  },
  {
    id: 'shifts',
    ar: 'شيفتات الأعضاء',
    en: 'Member shifts',
    doesAr: 'توزيع الأعضاء على الشيفتات والمواعيد داخل اليوم.',
    doesEn: 'Assigning members to shifts and time slots across the day.',
    tasksAr: ['إضافة شيفت', 'توزيع عضو على شيفت', 'أرشفة شيفت'],
    tasksEn: ['add a shift', 'put a member on a shift', 'archive a shift'],
    // Labels read out of app/shifts-page.tsx.
    stepsAr: [
      'افتح «شيفتات الأعضاء». فيه تابين: «إنشاء وتعديل المواعيد» و«توزيع الأعضاء».',
      '«شيفت جديد»: اكتب «اسم الشيفت» و«من» و«حتى» واضغط «حفظ الشيفت». الوقت بتوقيت النادي، والبداية مشمولة والنهاية غير مشمولة.',
      '«ربط الأعضاء بالشيفت»: حدد الأعضاء لكل شيفت، و«بدون شيفت» للي مش متوزع.',
      '«أرشفة» مش هتشتغل غير لما تنقل الأعضاء المرتبطين الأول.',
    ],
    stepsEn: [
      'Open «شيفتات الأعضاء» (Member shifts). The two tabs are «إنشاء وتعديل المواعيد» (Create & edit slots) and «توزيع الأعضاء» (Assign members).',
      '«شيفت جديد» (New shift): type «اسم الشيفت» (shift name), «من» (from) and «حتى» (to), then «حفظ الشيفت» (Save). Times are in club time, the start is included and the end is not.',
      '«ربط الأعضاء بالشيفت» (Link members to the shift): pick the members for each shift, and «بدون شيفت» (no shift) for whoever is unassigned.',
      '«أرشفة» (Archive) refuses until the members linked to the shift are moved first.',
    ],
  },
  {
    id: 'competitions',
    ar: 'البطولات والإنجازات',
    en: 'Competitions & achievements',
    doesAr: 'البطولات الداخلية بين الأعضاء، والنتائج، وإنجازات الأعضاء المعروضة.',
    doesEn: 'In-club competitions between members, their results, and the member achievements shown.',
    tasksAr: ['إضافة بطولة', 'تسجيل نتيجة', 'تسجيل إنجاز عضو'],
    tasksEn: ['add a competition', 'record a result', 'record a member achievement'],
    // Labels read out of app/competitions-page.tsx.
    stepsAr: [
      'افتح «البطولات والإنجازات». الصفحة فيها «البطولات والنتائج».',
      '«إضافة بطولة»: اكتب «اسم البطولة» و«الرياضة/التصنيف» و«التاريخ» و«المكان» واضغط «حفظ».',
      '«تسجيل إنجاز»: اختر «البطولة» و«العضو»، واكتب «المركز» و«الفئة/الوزن» و«ملاحظات»، وبعدها «حفظ الإنجاز».',
      '«أرشفة» بتشيل البطولة من القايمة ونتايجها بتفضل محفوظة، و«إعادة تفعيل» بترجّعها.',
    ],
    stepsEn: [
      'Open «البطولات والإنجازات» (Competitions & achievements). The page holds «البطولات والنتائج» (Competitions & results).',
      '«إضافة بطولة» (Add a competition): fill «اسم البطولة» (name), «الرياضة/التصنيف» (sport), «التاريخ» (date) and «المكان» (place), then «حفظ» (Save).',
      '«تسجيل إنجاز» (Record an achievement): pick «البطولة» (competition) and «العضو» (member), enter «المركز» (placing), «الفئة/الوزن» (class/weight) and «ملاحظات» (notes), then «حفظ الإنجاز» (Save the achievement).',
      '«أرشفة» (Archive) takes a competition off the list and keeps its results, and «إعادة تفعيل» (Reactivate) brings it back.',
    ],
  },
  {
    id: 'book',
    ar: 'الخزنة والمصروفات',
    en: 'Cash desk & expenses',
    doesAr: 'الخزنة اليومية، والمصروفات، والموردون، والورديات المالية.',
    doesEn: 'The daily cash desk, expenses, suppliers and financial shifts.',
    tasksAr: ['تسجيل مصروف', 'مراجعة الخزنة', 'إضافة مورد', 'إقفال شيفت', 'إقفال شهر'],
    tasksEn: ['record an expense', 'review the cash desk', 'add a supplier', 'close a shift', 'close a month'],
    // Labels read out of app/finance-book-page.tsx.
    stepsAr: [
      'افتح «الخزنة والمصروفات» من القائمة الجانبية. فيه تابات: «الخزنة والوردية» و«المصروفات» و«المشتريات وسداد الموردين» و«الفترات المقفولة».',
      'الشيفت: «فتح شيفت» برصيد افتتاحي، وفي الآخر «إقفال وتسليم الشيفت» بتكتب «النقد الفعلي» و«سبب الفرق إن وجد» وبعدها «تأكيد الإقفال».',
      'المصروف: من «إضافة مصروف» اكتب «الوصف» و«التصنيف» و«المبلغ» و«تاريخ المصروف».',
      'المشتريات: «فواتير الشراء» و«مستحق للموردين»، والبحث في «بحث في المصروفات والمشتريات».',
      'إقفال الشهر من «الفترات المقفولة». مش هيتقفل لو فيه شيفت مفتوح أو لم ينتهِ الشهر، وبعد الإقفال أي كتابة بتاريخ جوّاه بتترفض.',
    ],
    stepsEn: [
      'Open «الخزنة والمصروفات» (Cash desk & expenses) from the sidebar. The tabs are «الخزنة والوردية» (Cash & shift), «المصروفات» (Expenses), «المشتريات وسداد الموردين» (Purchases & supplier payments) and «الفترات المقفولة» (Closed periods).',
      'Shift: «فتح شيفت» (Open a shift) with a starting balance, then at the end «إقفال وتسليم الشيفت» (Close & hand over) with «النقد الفعلي» (actual cash), «سبب الفرق إن وجد» (reason for any difference) and «تأكيد الإقفال» (Confirm).',
      'Expense: from «إضافة مصروف» (Add an expense) fill «الوصف» (description), «التصنيف» (category), «المبلغ» (amount) and «تاريخ المصروف» (date).',
      'Purchases: «فواتير الشراء» (purchase invoices) and «مستحق للموردين» (owed to suppliers), searched from «بحث في المصروفات والمشتريات» (search expenses and purchases).',
      'Close a month from «الفترات المقفولة» (Closed periods). It will not close while a shift is open or the month has not ended, and once closed any write dated inside it is refused.',
    ],
  },
  {
    id: 'finance',
    ar: 'التحصيل',
    en: 'Collections',
    doesAr: 'المدفوعات والتحصيل: ما دُفع وما لم يُدفع، وطرق الدفع.',
    doesEn: 'Payments and collections: what was paid and what was not, and payment methods.',
    tasksAr: ['تسجيل دفعة', 'معرفة غير المدفوع', 'تصدير تحصيلات'],
    tasksEn: ['record a payment', 'see unpaid items', 'export collections'],
    // Labels read out of app/reports-page.tsx in its financial mode.
    stepsAr: [
      'افتح «التحصيل». الصفحة نفسها فيها «التحصيل والإيصالات».',
      'اختر الفترة من «اختر الفترة» («اليوم» / «آخر ٧ أيام» / «هذا الشهر» أو «من» و«إلى»)، وضيّق بـ «نوع التحصيل».',
      'سجّل دفعة من «تسجيل تحصيل»، وللفواتير اللي عليها باقي: «فواتير عليها رصيد» ثم «عرض وتحصيل».',
      '«تصدير CSV» بينزّل الصفحة، و«التقرير الشامل / حفظ PDF» بيطلع الملف الكامل بعد «خيارات التقرير الشامل».',
      '«الإجمالي المعتمد» هو المدفوع فعلًا؛ الفواتير المستحقة مش بتتحسب تحصيل.',
    ],
    stepsEn: [
      'Open «التحصيل» (Collections). The same page holds «التحصيل والإيصالات» (Collections & receipts).',
      'Pick the period in «اختر الفترة» (Today / Last 7 days / This month, or From and To) and narrow it with «نوع التحصيل» (collection type).',
      'Record a payment with «تسجيل تحصيل» (Record a collection), and for invoices with a balance use «فواتير عليها رصيد» then «عرض وتحصيل» (view & collect).',
      '«تصدير CSV» (Export CSV) downloads the page, and «التقرير الشامل / حفظ PDF» (Full report / save PDF) produces the full file after you set «خيارات التقرير الشامل» (its options).',
      '«الإجمالي المعتمد» (the approved total) is money actually taken; unpaid invoices are not counted as collected.',
    ],
  },
  {
    id: 'shop',
    ar: 'متجر المكملات',
    en: 'Supplement store',
    doesAr: 'بيع المنتجات داخل النادي، والمخزون، وإيصالات البيع.',
    doesEn: 'Selling products inside the club, stock and sale receipts.',
    tasksAr: ['بيع منتج', 'مراجعة المخزون', 'استلام مخزون', 'إلغاء فاتورة بيع'],
    tasksEn: ['sell a product', 'check stock', 'receive stock', 'void a sale invoice'],
    // Labels read out of app/shop-page.tsx.
    stepsAr: [
      'افتح «متجر المكملات». الشاشة للمالك والمدير. التابات: «نقطة البيع» و«المخزون والدفعات» و«فواتير البيع» و«الموردون والجرد والمرتجعات».',
      'قبل ما تبيع: «إضافة منتج» (الاسم، «الباركود»، «الفئة»، «سعر البيع»، «حد تنبيه المخزون») ثم «حفظ المنتج»، وبعدها «استلام دفعة» بكمية وتكلفة وتاريخ صلاحية.',
      'البيع من «نقطة البيع»: ابحث بالاسم أو الباركود، «إضافة للسلة»، اختر «العميل» و«طريقة الدفع»، وبعدها «تحصيل وإصدار فاتورة».',
      '«إلغاء كامل» بيرجّع الكمية ويعكس التحصيل؛ الفاتورة مش بتتحذف من السجل، وبتطبع «إشعار دائن».',
      'تحصيل المتجر مستقل عن تحصيل الاشتراكات، والإيصال «إيصال داخلي غير ضريبي».',
    ],
    stepsEn: [
      'Open «متجر المكملات» (Supplement store). The screen is for the owner and the manager. The tabs are «نقطة البيع» (Point of sale), «المخزون والدفعات» (Stock & batches), «فواتير البيع» (Sale invoices) and «الموردون والجرد والمرتجعات» (Suppliers, stocktake & returns).',
      'Before selling: «إضافة منتج» (Add a product) with «الباركود» (barcode), «الفئة» (category), «سعر البيع» (sale price) and «حد تنبيه المخزون» (low-stock threshold), then «حفظ المنتج» (Save), then «استلام دفعة» (Receive a batch) with quantity, unit cost and expiry.',
      'Sell from «نقطة البيع»: search by name or barcode, «إضافة للسلة» (Add to cart), pick «العميل» (customer) and «طريقة الدفع» (payment method), then «تحصيل وإصدار فاتورة» (Collect & issue the invoice).',
      '«إلغاء كامل» (Full void) returns the units and reverses the collection; the invoice stays in the record and prints «إشعار دائن» (a credit note).',
      'Store collection is separate from membership collection, and the receipt is «إيصال داخلي غير ضريبي» (an internal, non-tax receipt).',
    ],
  },
  {
    id: 'pulse',
    ar: 'متابعة الاشتراكات',
    en: 'Membership follow-up',
    doesAr: 'الأعضاء القريبون من الانتهاء أو الغائبون، مع اقتراحات متابعة.',
    doesEn: 'Members nearing expiry or drifting away, with suggested follow-ups.',
    tasksAr: ['معرفة الاشتراكات القريبة من الانتهاء', 'متابعة عضو غائب', 'اعتماد مقترح متابعة'],
    tasksEn: ['see memberships expiring soon', 'follow up with an absent member', 'approve a follow-up proposal'],
    // Labels read out of PulsePage in app/workspace.tsx.
    stepsAr: [
      'افتح «متابعة الاشتراكات»، واضغط «تحليل الآن» عشان تشغّل التحليل على الحضور والاشتراكات.',
      'كل مقترح بيقول السبب: «غياب يستحق المتابعة» أو «التجديد قرب» أو «الاشتراك انتهى»، وتحت «الدليل وتاريخ التقييم» تلاقي الأرقام.',
      '«اعتماد» بيسجل القرار باسمك وبيحوّل رسالة واتساب مقترحة للطابور، وبتخرج بس لو الواتساب مربوط. «رفض» بيقفل المقترح.',
      'بعد ما تتابع العضو، «إتمام المراجعة» بيقفل البند. التابات بتفلتر: المقترح والمعتمد والمكتمل و«كل السجل».',
      'Pulse مش بيغيّر اشتراك ولا مبلغ، ومش بيبعت حاجة من غير اعتمادك.',
    ],
    stepsEn: [
      'Open «متابعة الاشتراكات» (Membership follow-up) and press «تحليل الآن» (Evaluate now) to run it over attendance and memberships.',
      'Each proposal says why: «غياب يستحق المتابعة» (an attendance gap), «التجديد قرب» (a renewal is coming) or «الاشتراك انتهى» (the membership expired). The numbers are under «الدليل وتاريخ التقييم» (evidence & evaluation date).',
      '«اعتماد» (Approve) records the decision under your name and queues a suggested WhatsApp message that only goes out while WhatsApp is linked. «رفض» (Reject) closes the proposal.',
      'Once you have followed up, «إتمام المراجعة» (Complete review) closes the item. The tabs filter proposed, approved, completed and «كل السجل» (all history).',
      'Pulse changes no membership and no amount, and sends nothing without your approval.',
    ],
  },
  {
    id: 'reports',
    ar: 'التقارير',
    en: 'Reports',
    doesAr: 'تقارير الحضور والإيرادات والاشتراكات، وتصديرها.',
    doesEn: 'Attendance, revenue and membership reports, and exporting them.',
    tasksAr: ['تصدير تقرير', 'مراجعة إيرادات شهر', 'معرفة الإجمالي المعتمد'],
    tasksEn: ['export a report', 'review a month of revenue', 'read the approved total'],
    // Labels read out of app/reports-page.tsx (the non-financial «تقارير النادي» view).
    stepsAr: [
      'افتح «التقارير» من «المالية والتقارير» في القائمة الجانبية؛ الشاشة اسمها «تقارير النادي».',
      'اختر الفترة من فوق: «اليوم» أو «آخر ٧ أيام» أو «هذا الشهر»، أو اكتب «من» و«إلى».',
      'ضيّق بالبحث: «العضو أو رقم الإيصال»، و«نوع التحصيل» (اشتراكات / تدريب خارجي / رصيد مقدم / المتجر).',
      '«تصدير CSV» بينزّل صفوف الجدول، و«التقرير الشامل / حفظ PDF» بيفتح التقرير الكامل بعد ما تظبط «خيارات التقرير الشامل» (كل الفروع، وتضمين البيانات الصحية لو انت أدمن)، و«ملف Excel شامل بكل التفاصيل» بينزّل ملف إكسل بكل السجلات مش الصفحة الحالية بس.',
      'الأرقام فوق الجدول: «تحصيل الاشتراكات» و«مبيعات المتجر» و«تحصيل التدريب الخارجي» و«تحصيل رصيد مقدم»، و«الإجمالي المعتمد» اللي بيجمعهم.',
      'الجدول بأعمدة «الإيصال» و«التاريخ» و«العضو» و«النوع» و«الطريقة» و«المبلغ» و«الحالة» و«إجراءات»، ٢٥ صف في الصفحة مع «السابق» و«التالي».',
      'تحصيل فاتورة عليها رصيد مش من هنا: افتح «التحصيل» من القائمة، وفيه «فواتير عليها رصيد» و«عرض وتحصيل». الفواتير المستحقة مش بتتحسب تحصيل، فالإجمالي هنا هو المدفوع فعلًا.',
    ],
    stepsEn: [
      'Open «التقارير» (Reports) from «المالية والتقارير» (Money & reports) in the sidebar; the screen is titled «تقارير النادي» (Club reports).',
      'Pick the period at the top: «اليوم» (Today), «آخر ٧ أيام» (Last 7 days), «هذا الشهر» (This month), or type «من» (From) and «إلى» (To).',
      'Narrow it down: «العضو أو رقم الإيصال» (Member or receipt number) and «نوع التحصيل» (Collection type: memberships, external coaching, advance credit, shop).',
      '«تصدير CSV» (Export CSV) downloads the table rows, «التقرير الشامل / حفظ PDF» (Full report / save PDF) opens the full report once you set «خيارات التقرير الشامل» (all branches, and the health data if you are an admin), and «ملف Excel شامل بكل التفاصيل» (Complete detailed Excel workbook) downloads every matching record, not only the current page.',
      'The figures above the table are «تحصيل الاشتراكات» (membership collections), «مبيعات المتجر» (shop sales), «تحصيل التدريب الخارجي» (coaching collections), «تحصيل رصيد مقدم» (advance collections) and «الإجمالي المعتمد» (the approved total) that adds them up.',
      'The table columns are «الإيصال» (receipt), «التاريخ» (date), «العضو» (member), «النوع» (type), «الطريقة» (method), «المبلغ» (amount), «الحالة» (status) and «إجراءات» (actions), 25 rows a page with «السابق» (previous) and «التالي» (next).',
      'Collecting an invoice that carries a balance is not done here: open «التحصيل» (Collections) from the sidebar, which holds «فواتير عليها رصيد» (invoices with a balance) and «عرض وتحصيل» (view & collect). Unpaid invoices never count as collected, so the total here is money actually taken.',
    ],
  },
  {
    id: 'engagement',
    ar: 'المتابعة والدعم',
    en: 'Follow-up & support',
    doesAr: 'رسائل المتابعة مع الأعضاء، وطلبات الدعم، وحالة كل واحدة.',
    doesEn: 'Follow-up messages with members, support requests and their status.',
    tasksAr: ['مراجعة طلب دعم', 'إرسال متابعة لعضو', 'توثيق موافقة SMS'],
    tasksEn: ['review a support request', 'send a follow-up to a member', 'record SMS consent'],
    // Labels read out of app/engagement-page.tsx.
    stepsAr: [
      'افتح «المتابعة والدعم». أول الصفحة أربع خانات: «متابعة التجديد» و«رسائل تحتاج اعتمادًا» و«تذاكر مفتوحة» و«أجهزة مفعلة».',
      'فلتر بالتابات: «كل الأولويات» / «التجديد و SMS» / «تذاكر النادي» / «أجهزة الحضور»، أو ابحث في «بحث سريع في شاشة الفرع».',
      'موافقة SMS: «إدارة موافقة SMS» → اختر «العضو» → «القرار الموثق من العضو» («موافق على SMS» أو «إيقاف SMS») → «حفظ الموافقة».',
      'أولوية المتابعة بتتجاهل الفترة الملغاة، والتجديد المحجوز والتجميد بيمنعوا التنبيه المبكر.',
      'الصفحة بتوري أحدث 50 رسالة وتذكرة و50 متابعة، فالأقدم بيتوصل له بالبحث.',
    ],
    stepsEn: [
      'Open «المتابعة والدعم» (Follow-up & support). The four counters at the top are «متابعة التجديد» (renewal follow-up), «رسائل تحتاج اعتمادًا» (messages awaiting approval), «تذاكر مفتوحة» (open tickets) and «أجهزة مفعلة» (active devices).',
      'Filter with the tabs: «كل الأولويات» (all), «التجديد و SMS» (renewal & SMS), «تذاكر النادي» (club tickets), «أجهزة الحضور» (attendance devices), or use «بحث سريع في شاشة الفرع» (quick search).',
      'SMS consent: «إدارة موافقة SMS» (Manage SMS consent), pick the «العضو» (member), set «القرار الموثق من العضو» (the recorded decision: «موافق على SMS» or «إيقاف SMS»), then «حفظ الموافقة» (Save the consent).',
      'The follow-up priority ignores cancelled periods, and a booked renewal or a freeze suppresses the early warning.',
      'The page shows the latest 50 messages, tickets and follow-ups, so older ones are reached through search.',
    ],
  },
  {
    id: 'community',
    ar: 'رسائل الأعضاء',
    en: 'Member messages',
    doesAr: 'محادثات الأعضاء مع النادي من تطبيق العضو، والرد عليها.',
    doesEn: 'Member conversations with the club from the member app, and replying to them.',
    tasksAr: ['الرد على عضو', 'معرفة من ينتظر ردًا', 'بدء محادثة مع عضو'],
    tasksEn: ['reply to a member', 'see who is waiting for a reply', 'start a conversation with a member'],
    // Labels read out of app/community-page.tsx.
    stepsAr: [
      'افتح «رسائل الأعضاء» من «أعضاء» في القائمة. فوق فيه «غير مقروء» و«بانتظار الرد» و«محادثات اليوم» و«إجمالي المحادثات المفتوحة».',
      'دور على عضو من «بحث الأعضاء والمحادثات»، أو ابدأ من «بدء محادثة جديدة» بالـ«اختيار سريع للعضو».',
      'افتح المحادثة، اكتب في «الرد أو إرسال رسالة للعضو»، واضغط «حفظ الرد للعضو».',
      '«إغلاق المحادثة» بيقفلها، والرسائل بتوصل العضو جوه حسابه في التطبيق؛ مش بتتحول واتساب أو SMS تلقائيًا.',
      'تاب «إعلانات النادي» فيه إعلانات الفرع اللي بتظهر للعضو، و«إعلانات الفرع الفعالة» بيوري الشغال منها.',
    ],
    stepsEn: [
      'Open «رسائل الأعضاء» (Member messages) from «أعضاء» (Members) in the sidebar. The counters are «غير مقروء» (unread), «بانتظار الرد» (waiting for a reply), «محادثات اليوم» (today) and «إجمالي المحادثات المفتوحة» (open conversations).',
      'Find a member with «بحث الأعضاء والمحادثات» (search), or start one from «بدء محادثة جديدة» (New conversation) using «اختيار سريع للعضو» (quick member pick).',
      'Open the conversation, write in «الرد أو إرسال رسالة للعضو» (reply or send a message) and press «حفظ الرد للعضو» (Save the reply).',
      '«إغلاق المحادثة» (Close the conversation) closes it. Messages reach the member inside their app account; they do not turn into WhatsApp or SMS automatically.',
      'The «إعلانات النادي» (Club announcements) tab holds the branch announcements the member sees, and «إعلانات الفرع الفعالة» (active branch announcements) shows which are live.',
    ],
  },
  {
    id: 'whatsapp',
    ar: 'رسائل النادي',
    en: 'Club messages',
    doesAr: 'واتساب النادي: الربط، والقوالب، والإرسال اليدوي للأعضاء.',
    doesEn: 'The club WhatsApp: connecting it, templates and sending to members manually.',
    tasksAr: ['ربط واتساب النادي', 'إرسال رسالة لعضو', 'طلب موافقة عضو على رسائل واتساب'],
    tasksEn: ['connect the club WhatsApp', 'message a member', 'ask a member for WhatsApp consent'],
    stepsAr: [
      'افتح «رسائل النادي» من القائمة الجانبية.',
      'لطلب موافقة عضو على رسائل واتساب: اضغط «أرسل طلب الموافقة»، وبعدها «جهّز الطلبات».',
      'اضغط «لينك موافقة» عشان يظهر اللينك، وأرسله للعضو. اللينك بيشتغل مرة واحدة، وأي لينك جديد بيلغي اللي قبله.',
    ],
    stepsEn: [
      'Open «Club messages» from the sidebar.',
      'To ask a member for WhatsApp consent: press «أرسل طلب الموافقة» (Send the consent request), then «جهّز الطلبات» (Prepare the requests).',
      'Press «لينك موافقة» (Consent link) to show the link and send it to the member. The link works once, and a new one cancels the one before it.',
    ],
  },
  {
    id: 'announcements',
    ar: 'الرسائل الصوتية',
    en: 'Voice announcements',
    doesAr: 'إعلانات صوتية داخل النادي تُشغَّل على السماعات.',
    doesEn: 'In-club voice announcements played on the speakers.',
    tasksAr: ['إرسال إعلان صوتي', 'تجربة صوت', 'جدولة نداء يومي'],
    tasksEn: ['send a voice announcement', 'test the sound', 'schedule a daily call'],
    // Labels read out of app/announcements.tsx.
    stepsAr: [
      'افتح «الرسائل الصوتية» (إدارة النداءات الصوتية المجدولة)، واضغط «إضافة نداء جديد».',
      'اكتب «اسم النداء»، وارفع «ملف النداء الصوتي الأساسي» (WAV أو MP3). لازم ملف أساسي عشان تحفظ.',
      '«نغمة التنبيه» بتتظبط لوحدها، وتقدر ترفع «رفع نغمة مخصصة (WAV/MP3)». خلي بالك من «الحد الأقصى: 30.0 ثانية» للنداء كله.',
      '«جدولة النداء وتحديد أوقات البث»: «نوع الجدولة» (يوميًا / أيام محددة أسبوعيًا / يوم واحد فقط / كل عدد معين من الأيام)، وبعدين «+ إضافة موعد» للأوقات، وآخر حاجة «حفظ وجدولة النداء».',
      'قبل ما تحفظ جرّب «تجربة التسلسل كاملًا»، وفي القائمة «تشغيل تجريبي» و«تعديل» و«حذف» لكل نداء.',
      'التشغيل المجدول محتاج «تفعيل الصوت التلقائي للنداءات» والصفحة مفتوحة في الواجهة، وحالة كل نداء في «سجل تشغيل النداءات» (مجدول / قيد التشغيل / مكتمل / فشل التشغيل).',
    ],
    stepsEn: [
      'Open «الرسائل الصوتية» (the scheduled voice-call screen) and press «إضافة نداء جديد» (Add a new call).',
      'Type «اسم النداء» (the call name) and upload «ملف النداء الصوتي الأساسي» (the main audio file, WAV or MP3). A main file is required to save.',
      '«نغمة التنبيه» (the chime) is set for you, and «رفع نغمة مخصصة (WAV/MP3)» uploads your own. Watch «الحد الأقصى: 30.0 ثانية» (the 30-second ceiling) for the whole sequence.',
      'In «جدولة النداء وتحديد أوقات البث» (scheduling) pick «نوع الجدولة» (daily, chosen weekdays, one day only, every N days), add times with «+ إضافة موعد», then «حفظ وجدولة النداء» (Save and schedule).',
      'Before saving, try «تجربة التسلسل كاملًا» (test the whole sequence). Each call in the list has «تشغيل تجريبي» (test run), «تعديل» (edit) and «حذف» (delete).',
      'A scheduled call needs «تفعيل الصوت التلقائي للنداءات» (enable automatic audio) with the page open in front, and each call status is in «سجل تشغيل النداءات» (scheduled / playing / completed / failed).',
    ],
  },
  {
    id: 'music',
    ar: 'موسيقى النادي',
    en: 'Music room',
    doesAr: 'موسيقى النادي وقوائم التشغيل والتحكم في الصوت.',
    doesEn: 'Club music, playlists and volume control.',
    tasksAr: ['تشغيل قائمة', 'تغيير مستوى الصوت', 'ربط رابط منصة'],
    tasksEn: ['start a playlist', 'change the volume', 'link a platform playlist'],
    // Labels read out of app/music-room.tsx.
    stepsAr: [
      'افتح «موسيقى النادي». عندك «مكتبة الموسيقى» للملفات المحلية (MP3 / WAV / OGG / M4A / AAC / FLAC، 25 MB للملف) و«قوائم المنصات» للروابط.',
      'ارفع ملف من جهازك، أو الصق في «قوائم المنصات» «اسم القائمة» و«رابط المنصة» واضغط «حفظ وفتح المنصة».',
      'المنصات بتفتح في نافذة مستقلة، والتشغيل الكامل بيعتمد على حسابك عند المنصة نفسها.',
      '«المشغل المحلي» فيه «مستوى الصوت الفعلي» و«إيقاف الكل» و«عشوائي» و«تكرار المقطع».',
      'صوت الملفات المحلية بينزل لوحده لـ 10٪ وقت نداء النادي وبعدها بيرجع.',
    ],
    stepsEn: [
      'Open «موسيقى النادي» (Music room). «مكتبة الموسيقى» (the library) holds local files (MP3 / WAV / OGG / M4A / AAC / FLAC, 25 MB per file) and «قوائم المنصات» (platform playlists) holds links.',
      'Upload a file from the device, or paste «اسم القائمة» (playlist name) and «رابط المنصة» (platform link) in «قوائم المنصات» and press «حفظ وفتح المنصة» (Save and open).',
      'Platforms open in a separate window, and full playback depends on your own account with that platform.',
      '«المشغل المحلي» (the local player) has «مستوى الصوت الفعلي» (actual volume), «إيقاف الكل» (stop all), «عشوائي» (shuffle) and «تكرار المقطع» (repeat the track).',
      'Local files drop to 10% on their own while a club call is playing, then come back.',
    ],
  },
  {
    id: 'hr',
    ar: 'الموظفون والرواتب',
    en: 'Staff & payroll',
    doesAr: 'بيانات الموظفين، والحضور، والرواتب والمستحقات.',
    doesEn: 'Staff records, attendance, payroll and dues.',
    tasksAr: ['إضافة موظف', 'مراجعة راتب', 'تسجيل حضور موظف'],
    tasksEn: ['add a staff member', 'review payroll', 'record staff attendance'],
    // Labels read out of app/hr-page.tsx.
    stepsAr: [
      'افتح «الموظفون والرواتب». التابات: «الموظفون والحضور» و«الإجازات» و«الرواتب والتسويات».',
      '«إضافة موظف/مدرب وعقد»: «الاسم» و«الهاتف» و«الوظيفة» و«أساسي شهري» و«بدلات شهرية» و«بداية العقد» و«رصيد إجازة سنوي»، وبعدها «حفظ الملف».',
      'الحضور والانصراف من نفس الصفحة: «تسجيل حضور» و«تسجيل انصراف».',
      'ملفات الموظفين مستقلة عن حسابات الدخول، والراتب حساب إداري شهري كامل بيتصرف من «الرواتب والتسويات».',
    ],
    stepsEn: [
      'Open «الموظفون والرواتب» (Staff & payroll). The tabs are «الموظفون والحضور» (Staff & attendance), «الإجازات» (Leave) and «الرواتب والتسويات» (Payroll & settlements).',
      '«إضافة موظف/مدرب وعقد» (Add staff / coach and contract): «الاسم» (name), «الهاتف» (phone), «الوظيفة» (job), «أساسي شهري» (monthly base), «بدلات شهرية» (monthly allowances), «بداية العقد» (contract start) and «رصيد إجازة سنوي» (annual leave), then «حفظ الملف» (Save).',
      'Attendance is on the same page: «تسجيل حضور» (Check in) and «تسجيل انصراف» (Check out).',
      'Staff files are separate from sign-in accounts, and payroll is a full monthly administrative account run from «الرواتب والتسويات».',
    ],
  },
  {
    id: 'users',
    ar: 'المستخدمون والصلاحيات',
    en: 'Users & permissions',
    doesAr: 'من يدخل النظام وبأي دور وصلاحية: مالك، مدير، استقبال، مدرب.',
    doesEn: 'Who can sign in and with which role: owner, manager, reception, coach.',
    tasksAr: ['إضافة مستخدم', 'تغيير صلاحية مستخدم', 'إلغاء وصول', 'إعادة وصول'],
    tasksEn: ['add a user', 'change a user role', 'revoke access', 'restore access'],
    // Labels read out of app/team-page.tsx, checked on the live screen 24 Dec.
    stepsAr: [
      'افتح «المستخدمون والصلاحيات» من «الموظفون» في القائمة الجانبية. وصف الشاشة نفسه: «دعوة المستخدمين وتعديل الأدوار والفروع وإلغاء الوصول».',
      'لدعوة حد جديد: تاب «دعوة موظف جديد»، ولوحة «إضافة مستخدم بدعوة» بتفتح: اختر «الدور» (استقبال / مدير النادي / مدرب) و«الفروع المسموحة»، واضغط «إنشاء كود صالح 24 ساعة ولمرة واحدة».',
      'الكود صالح 24 ساعة ولمرة واحدة. المستخدم بيعمل حسابه بكلمة مروره بنفسه، وبعدها من «حسابه ← الانضمام لفريق» بيدخل الكود — لا تُشارك كلمة مرور.',
      '«معنى الصلاحيات» تحت الشاشة بيشرح كل دور: الاستقبال عرض فقط لحد ما مالك النادي يمنحه صلاحيات من بطاقة الموظف، مدير النادي بيشتغل جوه فروعه، والمدرب بيشوف أعضاؤه بس من غير أي مبالغ.',
      'من بطاقة الموظف: «تعديل الاسم والصلاحيات» لتغيير الدور والصلاحيات، و«إلغاء الوصول» بيوقف الحساب («الوصول موقوف»)، و«إعادة الوصول بالصلاحيات المحددة» بيرجّعه.',
      '«سجل الصلاحيات» بيوري مين غيّر إيه وامتى. المالك ثابت ومايتغيّرش من الشاشة دي.',
    ],
    stepsEn: [
      'Open «المستخدمون والصلاحيات» (Users & permissions) from «الموظفون» (Staff) in the sidebar. The screen describes itself as «دعوة المستخدمين وتعديل الأدوار والفروع وإلغاء الوصول» (invite users, edit roles and branch access, or revoke access).',
      'To invite someone: the «دعوة موظف جديد» (Invite a new staff member) tab opens the «إضافة مستخدم بدعوة» (Add a user by invitation) panel; pick the «الدور» (role: reception / club manager / coach) and the «الفروع المسموحة» (permitted branches), then press «إنشاء كود صالح 24 ساعة ولمرة واحدة» (create a code valid 24 hours, single use).',
      'The code is valid for 24 hours and a single use. The person creates their own account with their own password, then goes to «حسابه ← الانضمام لفريق» (their account, join a team) and enters the code: no password is ever shared.',
      '«معنى الصلاحيات» (what each permission means) under the screen spells out every role: reception is view-only until the owner grants it permissions from the staff card, a club manager works inside their branches, and a coach sees only their own members with no money at all.',
      'From the staff card: «تعديل الاسم والصلاحيات» (edit name and permissions) changes the role and permissions, «إلغاء الوصول» (revoke access) suspends the account («الوصول موقوف», access suspended), and «إعادة الوصول بالصلاحيات المحددة» (restore access with the chosen permissions) brings it back.',
      '«سجل الصلاحيات» (the permissions log) shows who changed what and when. The owner is fixed and cannot be changed from this screen.',
    ],
  },
  {
    id: 'import',
    ar: 'الاستيراد والنسخ',
    en: 'Import & backups',
    doesAr: 'استيراد الأعضاء من ملف، وأخذ نسخة احتياطية واستعادتها.',
    doesEn: 'Importing members from a file, and taking or restoring a backup.',
    tasksAr: ['استيراد أعضاء من ملف', 'أخذ نسخة احتياطية', 'استعادة نسخة'],
    tasksEn: ['import members from a file', 'take a backup', 'restore a backup'],
    // Labels read out of app/backup-panel.tsx and app/legacy-import.tsx.
    stepsAr: [
      'افتح «الاستيراد والنسخ». الصفحة فيها جزئين: «نسخة GymEG الكاملة والنسخ الخارجية» و«نقل بيانات النظام القديم».',
      'نسخة احتياطية: «تنزيل نسخة احتياطية كاملة»، وسيب الصفحة مفتوحة لحد ما تخلص.',
      'استيراد من برنامج قديم: اختر «نوع البيانات» («الأعضاء والاشتراكات» / «الباقات» / «مدفوعات تاريخية»)، واكتب «معرّف المصدر» — نفس القيمة لكل ملفات النظام القديم.',
      'ارفع الملف (CSV أو JSON حتى 1 MB، أو Excel XLSX حتى 2 MB — 500 سجل)، واربط الأعمدة، وراجع «معاينة أول 10 سجلات». مش هيحفظ مع وجود أي خطأ، وبيضيف بس من غير استبدال.',
      'بعد المراجعة علّم على «راجعت الفرع والمعاينة والتواريخ والمبالغ وأوافق على الإضافة» واضغط «حفظ الاستيراد».',
      '«استعادة النسخة» بتستبدل بيانات النادي الحالية، ولازم تكتب RESTORE للتأكيد؛ بيتحفظ نقطة استرجاع على الخادم قبلها، ولا رجوع بعد البدء.',
    ],
    stepsEn: [
      'Open «الاستيراد والنسخ» (Import & backups). The page has two halves: «نسخة GymEG الكاملة والنسخ الخارجية» (full backup and external copies) and «نقل بيانات النظام القديم» (moving an old system in).',
      'Backup: «تنزيل نسخة احتياطية كاملة» (Download a full backup) and leave the page open until it finishes.',
      'Import from an old system: pick «نوع البيانات» (members and subscriptions / packages / historic payments) and set «معرّف المصدر» (source id), the same value for every file from that old system.',
      'Upload the file (CSV or JSON up to 1 MB, or XLSX up to 2 MB, 500 records), map the columns and read «معاينة أول 10 سجلات» (the first 10 rows). It will not save while any row has an error, and it only adds, never replaces.',
      'Then tick «راجعت الفرع والمعاينة والتواريخ والمبالغ وأوافق على الإضافة» and press «حفظ الاستيراد» (Save the import).',
      '«استعادة النسخة» (Restore) replaces the club data, requires typing RESTORE to confirm, saves a restore point on the server first, and cannot be undone once it starts.',
    ],
  },
  {
    id: 'activity',
    ar: 'سجل النشاط',
    en: 'Activity',
    doesAr: 'سجل ما حدث في النادي: من فعل ماذا ومتى.',
    doesEn: 'The record of what happened in the club: who did what and when.',
    tasksAr: ['معرفة آخر التغييرات', 'تتبع من عدل بيانات'],
    tasksEn: ['see recent changes', 'trace who changed data'],
    // Labels read out of app/activity-log.tsx.
    stepsAr: [
      'افتح «سجل النشاط» من القائمة الجانبية.',
      'السجل بيوري آخر الأحداث: مين عمل إيه وامتى، وفيه «عرض أحداث أقدم» للتحميل الأقدم.',
      'الصفحة نفسها بتقول «سجل تشغيلي محفوظ؛ ليس شهادة تدقيق مستقلة»، فمتعتمدش عليه كدليل تدقيق.',
    ],
    stepsEn: [
      'Open «سجل النشاط» (Activity) from the sidebar.',
      'The log shows the latest events: who did what and when, with «عرض أحداث أقدم» (Show older events) to load further back.',
      'The page states «سجل تشغيلي محفوظ؛ ليس شهادة تدقيق مستقلة» (a kept operational record, not an independent audit certificate), so do not rely on it as audit evidence.',
    ],
  },
  {
    id: 'settings',
    ar: 'الإعدادات',
    en: 'Settings',
    doesAr: 'إعدادات النادي: الاسم والشعار والألوان والفروع والاشتراك والنسخ الاحتياطي.',
    doesEn: 'Club settings: name, logo, colours, branches, subscription and backups.',
    tasksAr: ['تغيير اسم النادي أو شعاره', 'إضافة فرع', 'تغيير الألوان', 'تغيير العملة أو المنطقة الزمنية'],
    tasksEn: ['change the club name or logo', 'add a branch', 'change the colours', 'change the currency or time zone'],
    // Labels read out of app/club-settings.tsx (SettingsPanel delegates to it).
    stepsAr: [
      'افتح «الإعدادات». الصفحة فيها «بيانات النادي» و«الفروع» و«الباقة والترخيص» و«إدارة الفروع» و«دعوة إلى الفريق» وإعدادات الدفع.',
      '«تعديل الاسم والشعار»: غيّر «اسم النادي» أو الشعار واضغط «حفظ التغييرات».',
      '«بيانات النادي» فيها «المنطقة الزمنية» و«العملة» و«لغة الواجهة» و«لغة رسائل الأعضاء».',
      'فرع جديد من «الفروع» → «فرع جديد»، وكل فرع بمديره وحضوره المستقل.',
      'الدفع الأونلاين من «تفعيل الدفع الأونلاين في تطبيق العضو» و«بوابة الدفع الافتراضية»، وبعدها «حفظ إعدادات الدفع».',
    ],
    stepsEn: [
      'Open «الإعدادات» (Settings). The page holds «بيانات النادي» (club details), «الفروع» (branches), «الباقة والترخيص» (plan and licence), «إدارة الفروع» (branch management), «دعوة إلى الفريق» (invite the team) and the payment settings.',
      '«تعديل الاسم والشعار» (Edit the name and logo): change «اسم النادي» (club name) or the logo and press «حفظ التغييرات» (Save the changes).',
      '«بيانات النادي» also holds «المنطقة الزمنية» (time zone), «العملة» (currency), «لغة الواجهة» (interface language) and «لغة رسائل الأعضاء» (member message language).',
      'Add a branch from «الفروع» then «فرع جديد» (New branch). Each branch has its own manager and attendance.',
      'Online payment starts with «تفعيل الدفع الأونلاين في تطبيق العضو» (enable online payment in the member app) and «بوابة الدفع الافتراضية» (default gateway), then «حفظ إعدادات الدفع» (Save the payment settings).',
    ],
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

/**
 * The words a person actually types, per screen. The formal names are not what anyone says out
 * loud - «عايز أطبع كارت» is how the passes screen gets asked for - so the everyday words live
 * here, next to the guide they steer. Deterministic: no model ever adds to this list at runtime.
 */
const ALIASES: Record<string, {ar: string[]; en: string[]}> = {
  overview: {ar: ['ملخص', 'يومك', 'الرئيسية'], en: ['summary', 'overview', 'home']},
  memberConsole: {ar: ['اعضاء', 'عضو', 'اشتراك عضو', 'ملف'], en: ['members', 'member']},
  operations: {ar: ['تجميد', 'فريز', 'تجديد', 'اشتراك', 'حجز فترة'], en: ['freeze', 'renew', 'renewal', 'membership']},
  attendance: {ar: ['حضور', 'انصراف', 'مغادرة', 'دخول'], en: ['attendance', 'checkin', 'checkin', 'checkout']},
  cards: {ar: ['كارت', 'كروت', 'باركود', 'كارت عضو'], en: ['card', 'cards', 'pass', 'passes', 'barcode']},
  classes: {ar: ['حصة', 'حصص', 'حجز', 'حجوزات'], en: ['class', 'classes', 'booking', 'bookings']},
  training: {ar: ['برنامج', 'برامج', 'تمارين', 'تمرين'], en: ['program', 'programs', 'workout', 'exercise']},
  coaches: {ar: ['مدرب', 'مدربين', 'عمولة', 'نسبة'], en: ['coach', 'coaches', 'commission', 'settlement']},
  shifts: {ar: ['شيفت', 'مواعيد', 'توزيع'], en: ['shift', 'shifts', 'slot']},
  competitions: {ar: ['بطولة', 'بطولات', 'انجاز', 'انجازات'], en: ['competition', 'competitions', 'achievement']},
  book: {ar: ['شيفت', 'خزنة', 'وردية', 'مصروف', 'مصروفات', 'درج'], en: ['shift', 'cash', 'expense', 'expenses', 'drawer']},
  finance: {ar: ['مديونية', 'مديونيات', 'متأخرات', 'تحصيل', 'دفعة', 'دفعات', 'مستحقات', 'فلوس'], en: ['dues', 'collect', 'collection', 'payment', 'outstanding']},
  shop: {ar: ['متجر', 'منتج', 'منتجات', 'بيع', 'مخزون'], en: ['shop', 'store', 'product', 'products', 'stock', 'sale']},
  pulse: {ar: ['متابعة', 'منتهي', 'قريب من الانتهاء', 'غياب'], en: ['pulse', 'followup', 'expiring', 'absence']},
  reports: {ar: ['تقرير', 'تقارير', 'تصدير', 'ايرادات'], en: ['report', 'reports', 'export', 'csv', 'revenue']},
  engagement: {ar: ['تذكرة', 'تذاكر', 'دعم', 'موافقة', 'sms'], en: ['ticket', 'tickets', 'support', 'consent', 'sms']},
  community: {ar: ['رسالة', 'رسائل', 'محادثة', 'شات', 'رسائل الاعضاء'], en: ['message', 'messages', 'conversation', 'chat']},
  announcements: {ar: ['نداء', 'نداءات', 'صوت', 'اعلان', 'ميكروفون'], en: ['announcement', 'voice', 'call', 'speaker']},
  music: {ar: ['موسيقى', 'اغاني', 'قائمة', 'قوائم'], en: ['music', 'playlist', 'song', 'songs']},
  hr: {ar: ['موظف', 'موظفين', 'راتب', 'رواتب', 'اجازة'], en: ['staff', 'salary', 'payroll', 'leave']},
  users: {ar: ['صلاحيات', 'مستخدم', 'مستخدمين', 'دعوة', 'دور'], en: ['permissions', 'user', 'users', 'invite', 'role']},
  import: {ar: ['استيراد', 'نسخة', 'احتياطي', 'اكسل', 'استعادة'], en: ['import', 'backup', 'restore', 'excel', 'xlsx']},
  settings: {ar: ['اعدادات', 'شعار', 'فرع', 'فروع', 'عملة', 'لوجو'], en: ['settings', 'logo', 'branch', 'branches', 'currency']},
  activity: {ar: ['سجل', 'نشاط', 'احداث', 'من عدل'], en: ['activity', 'log', 'history']},
  whatsapp: {ar: ['واتساب', 'واتس', 'قوالب'], en: ['whatsapp', 'template', 'templates']},
};

const AR_STOP = new Set([
  'من','في','على','الى','إلى','عن','مع','ازاي','إزاي','ازاى','كيف','عايز','عاوز','عايزه','اريد','أريد','ممكن','لو','انا','أنا','انت','أنت','هو','هي','احنا','هم','ايه','إيه','ليه','امتى','إمتى','فين','بتاع','عندى','عندي','فيه','مش','ما','لا','ده','دي','عشان','علشان','بس','او','أو','يا','كل','اي','أي','حاجه','حاجة','بتعمل','بعمل','اعمل','أعمل',
]);
const EN_STOP = new Set([
  'how','do','does','i','the','a','an','can','you','to','my','me','is','it','what','where','when','for','with','on','in','of','and','or','we','they','this','that','there','please','want','need','make','get',
]);

/** Fold the letters people type differently, and drop diacritics and tatweel. */
function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function words(input: string): string[] {
  return normalizeText(input)
    .split(' ')
    .filter((word) => word.length >= 3 && !AR_STOP.has(word) && !EN_STOP.has(word));
}

/**
 * One word from the question against one word the guide uses. Prefix matching covers what Arabic
 * does to a verb when a person types it («اطبع» against «طباعة») without letting short noise match.
 */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const shortest = Math.min(a.length, b.length);
  if (shortest < 3) return false;
  // «أجمّد» against «تجميد»: Arabic puts a prefix on the verb, so the shorter word can sit at the
  // end of the longer one. A shared beginning is the other half of the same idea.
  if (shortest >= 3 && (a.endsWith(b) || b.endsWith(a))) return true;
  return shortest >= 4 && (a.startsWith(b) || b.startsWith(a));
}

/**
 * The sections a question names, best match first. Deterministic on purpose: the formal name, the
 * examples and the everyday words each section carries - never the model's judgement, so the prompt
 * cannot grow because the model guessed at a screen nobody asked about.
 */
export function sectionsNamedBy(question: string, limit = 3): string[] {
  const asked = words(question);
  if (!asked.length) return [];
  const scored: Array<{id: string; score: number}> = [];
  for (const section of GUIDE_SECTIONS) {
    const names = words(`${section.ar} ${section.en}`);
    const alias = ALIASES[section.id] ?? {ar: [], en: []};
    const everyday = words([
      ...section.tasksAr, ...section.tasksEn, ...alias.ar, ...alias.en,
    ].join(' '));
    let score = 0;
    for (const word of asked) {
      // An exact word beats a prefix, and a name beats an everyday word: «إكسل» is the import
      // screen's own word, while «أعضاء» merely appears in several screens' examples.
      if (names.includes(word)) score += 4;
      else if (names.some((name) => sameWord(word, name))) score += 3;
      else if (everyday.includes(word)) score += 2;
      else if (everyday.some((term) => sameWord(word, term))) score += 1;
    }
    if (score > 0) scored.push({id: section.id, score});
  }
  return scored
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit)
    .map((entry) => entry.id);
}

/**
 * The compact guide text that goes into the model prompt, in the user's language.
 *
 * Every section's name and purpose is always there, because the assistant has to be able to point
 * at any screen. The steps are not: they are the expensive part of the prompt, and the cases that
 * need them are the screen the person is on and the screen the question names. Carrying all 25
 * sections' steps cost about 5.5k tokens on every question, on a free model with a quota.
 */
export function guideText(lang: 'ar' | 'en', opts: {section?: string; question?: string} = {}): string {
  const rule = lang === 'ar'
    ? 'اسم القسم بيتبع لغة ردك: رد عربي يكتب الاسم العربي، ورد إنجليزي يكتب الاسم الإنجليزي. العمودين التاني والتالت هما الاسمان، والمعرّف الإنجليزي الأول للتنظيم بس — متكتبهوش في ردك أبدًا.'
    : 'The section name follows the language of your answer: an Arabic answer uses the Arabic name, an English answer uses the English name. The second and third columns are the two names; the id in the first column is for organisation only and never appears in your answer.';
  const withSteps = new Set<string>();
  const current = opts.section ? guideFor(opts.section) : undefined;
  if (current && (current.stepsAr ?? []).length) withSteps.add(current.id);
  for (const id of sectionsNamedBy(opts.question ?? '')) withSteps.add(id);
  return [rule, ...GUIDE_SECTIONS.map((s) => {
    const does = lang === 'ar' ? s.doesAr : s.doesEn;
    const tasks = (lang === 'ar' ? s.tasksAr : s.tasksEn).join(lang === 'ar' ? '، ' : ', ');
    const steps = withSteps.has(s.id) ? ((lang === 'ar' ? s.stepsAr : s.stepsEn) ?? []) : [];
    const stepText = steps.length ? ` | ${lang === 'ar' ? 'الخطوات' : 'steps'}: ${steps.map((step, index) => `${index + 1}) ${step}`).join(' ')}` : '';
    return `- ${s.id} | ${s.ar} | ${s.en} | ${does} | ${lang === 'ar' ? 'أمثلة' : 'examples'}: ${tasks}${stepText}`;
  })].join('\n');
}
