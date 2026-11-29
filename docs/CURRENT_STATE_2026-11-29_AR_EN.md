# الحالة الحالية للمصدر — 29 نوفمبر 2026

هذه الوثيقة تجمع الحقوق التي يمكن إثباتها من المصدر نفسه. الوثائق المؤرخة أدناه تبقى سجلات لتلك التواريخ، ولا تُقرأ كأنها إصدارات اليوم.

| العنصر | القيمة الحالية | المصدر |
|---|---|---|
| Manager Android | 1.1.11 (`versionCode` 16) | `public/downloads/gymeg-management-android.json` |
| Members Android | 1.1.10 (`versionCode` 15) | `public/downloads/gymeg-members-android.json` |
| Support Android | 1.0.11 (`versionCode` 15) | `public/downloads/support-android.json` |
| Windows | 1.1.20 | `app/lib/windows-release.ts` |
| الصفحات العامة القابلة للفهرسة | 5: `/`, `/en/about`, `/demo`, `/terms`, `/privacy` | `app/lib/seo.ts` |
| اختبارات الوحدة الحالية | 751 (744 ناجحًا، 0 فشل، 7 متخطية) | `npm test` على الشجرة الحالية بعد إصلاح `support.stop`؛ رقم 371 في `docs/PRODUCTION_READINESS_AUDIT_2026-11-17_AR.md` سجل تاريخي |
| بوابة الدفع | موجودة في المصدر: توقيع intent وcallback | `app/lib/payment-gateway.ts`, `app/api/payments/webhook/route.ts` |

## نتائج البوابات على نسخة العمل هذه

- `npm run typecheck`: نجح.
- `npm run lint`: نجح.
- `npm test`: 751 اختبارًا؛ 744 نجاحًا، 0 فشل، 7 متخطية (بعد إصلاح `support.stop`).
- `npm run test:integration`: 41 مجموعة محلية نجحت، 0 فشل؛ 3 اختبارات خارجية و6 اختبارات مشروطة بقاعدة البيانات متخطية.
- `npm run build`: نجح؛ 27 صفحة ثابتة، وبقية المسارات ديناميكية.
- `npm run release:check`: نجح في مطابقة بيانات APK/Windows؛ توقيع APK موسوم `UNVERIFIED` لغياب `apksigner/keytool` في بيئة الفحص.
- `npm run check:env`: نجح؛ ربط مالك المنصة غائب محلياً وأسرار الدفع منفصلة عن session/auth/cron.
- `npm run verify:payment`: نجح بمفاتيح مؤقتة لتوقيع intent وHMAC؛ بوابة الـ sandbox الحقيقية `UNVERIFIED`.
- `npm start` + `npm run smoke`: نجح خادم الـ standalone على المنفذ 3000، واجتازت 8 صفحات عامة فحص الحالة و`lang/dir` من السيرفر؛ أُوقف الخادم بعد الفحص.
- اختبار تفاعلي موسّع في المتصفح الداخلي: زيارة صفحات الموقع والتطبيق/الدعم/التثبيت/الدخول/الشروط والخصوصية، تبديل EN↔AR مع مزامنة `lang/dir`، الوضع الليلي/النهاري، الحركة، تبويبات لقطات النظام، أسئلة الشائعة، وتعبئة نماذج الدخول والعضو ببيانات وهمية دون إرسال.
- فحص روابط التحميل: ملفات APK وPDF السابقة تعيد 200، ورابط Windows يعيد 307 إلى Github (التنميل الخارجي لم يُختبر). أُصلحت مزامنة `lang/dir` عند تبديل اللغة في `usePreference` بعد أن ظهر الخلل في صفحتي الدخول والعضو.
- أُصلح `support.stop` الذي كان يعيد 503 في الإنتاج: كان يطلب `FOR UPDATE` على جدول `gymos.commercial_audit` المُلحق فقط والذي سُحبت منه صلاحيتا UPDATE/DELETE من `gymos_app`. أصبح يعتمد على قفل الـ advisory الحالي مع SELECT عادي، مع اختبار انحدار في `tests/support-stop-sql.test.mjs`. بعد النشر أعاد `/api/version` الـ SHA `9ce5522dfd2228d822f927f47f7271b622160260`، وأعاد `support.start` ثم `support.stop` في الإنتاج 200 مع حدثي `support.started` و`support.ended` في سجل الإدارة (06:48:10 و06:48:11 UTC) دون 503.
- جرى تعقب الرسالة المحفوظة من تطبيق العضو في واجهة المالك: ظهرت في مركز الإشعارات ثم في محادثة `رسائل الأعضاء` بصيغة `العضو: اختبار من تطبيق العضو — 29 نوفمبر 2026` دون رد أو تعديل.
- رُوجعت شاشة `المستخدمون والصلاحيات`/`صلاحيات المدير والموظفين` في مساحة Morgan Club قراءةً فقط؛ لم يُقدّم حساب موظف مستقل، لذا لم تُختبر جلسة مدير/استقبال فعلية.

## ما لا تثبت هذه الوثيقة

- التركيب على أجهزة فعلية، أو إشعارات FCM/WebPush/WhatsApp الحقيقية، أو تسليم الإشعارات على الأجهزة.
- تشغيل cron على Vercel، أو توقيع APK/EXE الفعلي، أو تقييد مفاتيح Firebase في Google Cloud.
- أن commit المنشور على Vercel يطابق commit الذي رُوجع؛ يجب فحص ذلك في المنصة نفسها.
- بوابة دفع فعلية بمفاتيح sandbox، أو idempotency لدى مزوّد حقيقي؛ الفحص المحلي يختبر التوقيع فقط.
- البوابات المحلية أُعيد تشغيلها على نسخة العمل هذه، لكنها لا تُغني عن بنود `docs/EXTERNAL_ACCEPTANCE_2026-11-29_AR_EN.md`.

## Arabic/English summary

Source-derived facts only: Android 1.1.11 / 1.1.10 / 1.0.11, Windows 1.1.20, five public pages, and an existing payment-gateway integration. The 371-test figure is historical; the current gates are 751 unit tests (744 pass, 0 fail, 7 skipped) on the tree with the `support.stop` fix, 41 integration suites, typecheck, lint, build, release consistency, env/payment boundary checks, an 8-page standalone smoke run and an extended in-browser interaction pass. `support.stop` no longer requests `FOR UPDATE` on the append-only audit table; the deployed build `9ce5522` returned 200 for `support.start` and `support.stop` with matching audit events. The saved member message was found in the owner notification center and conversation; staff permissions were reviewed in UI only. Device, provider, scheduler and signing checks remain external acceptance items.
