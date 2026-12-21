# GymEG — نظام إدارة صالات الرياضة

منصة واحدة لإدارة أكثر من نادٍ، بالعربية والإنجليزية، بواجهة تعمل من اليمين إلى اليسار، على الويب وعلى سطح المكتب (Windows) وعلى تطبيق الأعضاء.

## لمن

لأصحاب الصالات والمديرين والاستقبال والمدربين في مصر. الحساب واحد، وكل نادٍ فيه بياناته وصلاحياته المنفصلة.

## ما يفعله اليوم

هذه هي الأقسام التي تظهر فعليًا في مساحة النادي على [gymeg.com](https://gymeg.com):

- **الأعضاء**: تسجيل الأعضاء وملفاتهم، والاشتراكات والباقات والتجميد والتجديد.
- **الحضور**: دخول بالباركود أو QR أو سيريال الكارت، وعدد الموجودين داخل النادي في اللحظة نفسها.
- **التحصيل والفواتير**: دفعات مسجّلة على حساب كل عضو، وإيصالات بأرقام، وفواتير بالعربي والإنجليزي.
- **الخزينة والمصروفات**: حركة نقدية يومية، وإغلاق يومي.
- **التقارير**: تقارير الاشتراكات والتحصيل والحضور، وسجل نشاط لكل عملية حساسة.
- **الفروع والصلاحيات**: أكثر من فرع من حساب واحد، وصلاحيات منفصلة للمالك والمدير والاستقبال والمدرب.
- **الخدمات**: الحصص والحجوزات، برامج التدريب، المدربون الخارجيون، المسابقات، ورديات الأعضاء، ومتجر المكمّلات.
- **التواصل**: رسائل الأعضاء، رسائل النادي، الإعلانات الصوتية، والمتابعة.
- **مساعد GymEG**: مساعد داخل التطبيق يجيب من بيانات النادي نفسها.
- **أتمتة واتساب**: رسائل بقواعد من رقم النادي، لمن وافق على الاستلام، باعتماد قبل الإرسال.
- **لوحة المالك**: الأندية والتراخيص وطلبات الدعم.

النسخة التجريبية 30 يومًا كاملة، بلا كارت، ثم تختار باقة.

## الباقات والأسعار

كما هي منشورة على [gymeg.com/pricing](https://gymeg.com/pricing):

| الباقة | شهريًا | سنويًا | الفروع | الأعضاء | الموظفون |
|---|---:|---:|---:|---:|---:|
| Basic | 500 ج.م | 5,000 ج.م | 1 | 150 | 5 |
| Standard | 950 ج.م | 9,500 ج.م | 2 | 500 | 20 |
| Pro | 1,900 ج.م | 19,000 ج.م | 100 | 10,000 | 1,000 |

رسائل SMS في كل باقة. الفرع الإضافي 400 ج.م شهريًا. الأسعار المنشورة في صفحة الباقات هي المرجع، وهي تُقرأ من كتالوج النشر في قاعدة البيانات.

## كيف يعمل

- **الأصل**: نسخة Oracle المجانية تخدم gymeg.com مباشرة، وخلفها Cloudflare.
- **الاحتياطي**: Vercel يعمل كبديل عند تعطّل الأصل، ويحوّل إليه عامل Cloudflare.
- **النسخ الاحتياطي**: نسخة مشفّرة يومية، مع تصدير كامل واستعادة يتحكم فيها المالك.
- **سطح المكتب**: تطبيق Windows (WPF + WebView2) يعرض نفس الواجهة، ونسخته الحالية في [`app/lib/windows-release.ts`](app/lib/windows-release.ts).

## كيف تحصل عليه

- الموقع: [gymeg.com](https://gymeg.com)
- تحميل Windows: [gymeg.com/downloads/windows](https://gymeg.com/downloads/windows)

---

# GymEG — gym management system

One platform for running more than one club, in Arabic and English, right-to-left, on the web, on Windows desktop, and in a member app.

Colour, spacing, radius and type values, and the file each one was read from, are recorded in [DESIGN.md](DESIGN.md).

## Who it is for

Gym owners, managers, reception staff and trainers in Egypt. One account, and every club has its own data and its own permissions.

## What it does today

These are the sections that actually appear in the club workspace on [gymeg.com](https://gymeg.com):

- **Members**: member records, memberships, plans, freezing and renewal.
- **Attendance**: check-in by barcode, QR or card serial, with the number of people inside the club at that moment.
- **Collections and receipts**: payments recorded against each member's account, numbered receipts, invoices in Arabic and English.
- **Cash desk and expenses**: daily cash movement and a daily close.
- **Reports**: subscription, collection and attendance reports, plus an append-only activity log.
- **Branches and permissions**: several branches from one account, with separate permissions for owner, manager, reception and trainer.
- **Member services**: classes and bookings, training programs, external coaches, competitions, member shifts, supplement store.
- **Communication**: member messages, club messages, voice announcements, follow-up.
- **GymEG assistant**: an in-app assistant that answers from the club's own data.
- **WhatsApp automation**: rule-based messages from the club's number, to members who opted in, with approval before sending.
- **Owner dashboard**: clubs, licences and support requests.

The trial is 30 days, no card, then you choose a plan.

## Report export limits

حدود تصدير التقارير: الطلب الواحد يغطي 366 يومًا كحد أقصى وحتى 50,000 حدث مؤرشف (و10,000 صف تفصيلية لتصدير HTML/PDF). يجب تقسيم الفترات الطويلة إلى طلبات منفصلة حسب الفترة؛ عند تجاوز الحد يعيد API رمز 400 أو 413 مع كائن `cap` قابل للقراءة آليًا (`maxDays`, `maxEvents`, `maxRows`). لا يوجد ترقيم صفحات تلقائي.

"Complete report" means every matching record **inside one request**, not an unbounded club lifetime. `/api/reports/export` enforces these exact per-request caps:

- Period: `to - from` may not exceed **366 days** (`periodUpToOneYear`, HTTP 400).
- Archived activity: at most **50,000 events** per branch selection/period (`narrowPeriod`, HTTP 413). The query fetches 50,001 rows only to detect the cap; there is no automatic pagination.
- HTML/PDF output: at most **10,000 detail rows** (`useExcelOrNarrowPeriodForPDF`, HTTP 413). The `xlsx` workbook format has no row cap beyond the 50,000-event archive rule.

Large histories must be **split by period** (for example month by month) and exported one request at a time; narrow the period further whenever the 50,000-event cap is reached. When a cap is hit the API returns HTTP 400 or 413 with JSON containing `error`, a human-readable `message`, and a machine-readable `cap` object (`maxDays`, `maxEvents` or `maxRows`). No cap is raised by this release.

## Plans and prices

As published on [gymeg.com/pricing](https://gymeg.com/pricing):

| Plan | Monthly | Yearly | Branches | Members | Staff |
|---|---:|---:|---:|---:|---:|
| Basic | 500 EGP | 5,000 EGP | 1 | 150 | 5 |
| Standard | 950 EGP | 9,500 EGP | 2 | 500 | 20 |
| Pro | 1,900 EGP | 19,000 EGP | 100 | 10,000 | 1,000 |

SMS is included in every plan, and an extra branch is 400 EGP a month. The pricing page is the reference, and it reads the published catalogue in the database.

## How it runs

- **Origin**: a free Oracle instance serves gymeg.com directly, behind Cloudflare.
- **Fallback**: Vercel, which a Cloudflare worker fails over to when the origin is down.
- **Backups**: an encrypted daily backup, with a full export and an owner-controlled restore.
- **Desktop**: a Windows app (WPF + WebView2) showing the same interface; its current version lives in [`app/lib/windows-release.ts`](app/lib/windows-release.ts).

## How to get it

- Website: [gymeg.com](https://gymeg.com)
- Windows download: [gymeg.com/downloads/windows](https://gymeg.com/downloads/windows)
