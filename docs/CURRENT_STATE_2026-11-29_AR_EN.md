# الحالة الحالية للمصدر — 29 نوفمبر 2026

هذه الوثيقة تجمع الحقوق التي يمكن إثباتها من المصدر نفسه. الوثائق المؤرخة أدناه تبقى سجلات لتلك التواريخ، ولا تُقرأ كأنها إصدارات اليوم.

| العنصر | القيمة الحالية | المصدر |
|---|---|---|
| Manager Android | 1.1.11 (`versionCode` 16) | `public/downloads/gymeg-management-android.json` |
| Members Android | 1.1.10 (`versionCode` 15) | `public/downloads/gymeg-members-android.json` |
| Support Android | 1.0.11 (`versionCode` 15) | `public/downloads/support-android.json` |
| Windows | 1.1.20 | `app/lib/windows-release.ts` |
| الصفحات العامة القابلة للفهرسة | 5: `/`, `/en/about`, `/demo`, `/terms`, `/privacy` | `app/lib/seo.ts` |
| اختبارات الوحدة الحالية | 749 (742 ناجحًا، 0 فشل، 7 متخطية) | `npm test` على الشجرة المدمجة مع `origin/main`؛ رقم 371 في `docs/PRODUCTION_READINESS_AUDIT_2026-11-17_AR.md` سجل تاريخي |
| بوابة الدفع | موجودة في المصدر: توقيع intent وcallback | `app/lib/payment-gateway.ts`, `app/api/payments/webhook/route.ts` |

## نتائج البوابات على نسخة العمل هذه

- `npm run typecheck`: نجح.
- `npm run lint`: نجح.
- `npm test`: 749 اختبارًا؛ 742 نجاحًا، 0 فشل، 7 متخطية (بعد دمج تحديثات `origin/main`).
- `npm run test:integration`: 41 مجموعة محلية نجحت، 0 فشل.
- `npm run build`: نجح؛ 27 صفحة ثابتة، وبقية المسارات ديناميكية.
- `npm run release:check`: نجح في مطابقة بيانات APK/Windows؛ توقيع APK موسوم `UNVERIFIED` لغياب `apksigner/keytool` في بيئة الفحص.
- `npm run check:env`: نجح؛ ربط مالك المنصة غائب محلياً وأسرار الدفع منفصلة عن session/auth/cron.
- `npm run verify:payment`: نجح بمفاتيح مؤقتة لتوقيع intent وHMAC؛ بوابة الـ sandbox الحقيقية `UNVERIFIED`.
- `npm start` + `npm run smoke`: نجح خادم الـ standalone على المنفذ 3001، واجتازت 8 صفحات عامة فحص الحالة و`lang/dir` من السيرفر؛ أُوقف الخادم بعد الفحص.
- اختبار تفاعلي موسّع في المتصفح الداخلي: زيارة صفحات الموقع والتطبيق/الدعم/التثبيت/الدخول/الشروط والخصوصية، تبديل EN↔AR مع مزامنة `lang/dir`، الوضع الليلي/النهاري، الحركة، تبويبات لقطات النظام، أسئلة الشائعة، وتعبئة نماذج الدخول والعضو ببيانات وهمية دون إرسال.
- فحص روابط التحميل: ملفات APK وPDF السابقة تعيد 200، ورابط Windows يعيد 307 إلى Github (التنميل الخارجي لم يُختبر). أُصلحت مزامنة `lang/dir` عند تبديل اللغة في `usePreference` بعد أن ظهر الخلل في صفحتي الدخول والعضو.

## ما لا تثبت هذه الوثيقة

- التركيب على أجهزة فعلية، أو إشعارات FCM/WebPush/WhatsApp الحقيقية، أو تسليم الإشعارات على الأجهزة.
- تشغيل cron على Vercel، أو توقيع APK/EXE الفعلي، أو تقييد مفاتيح Firebase في Google Cloud.
- أن commit المنشور على Vercel يطابق commit الذي رُوجع؛ يجب فحص ذلك في المنصة نفسها.
- بوابة دفع فعلية بمفاتيح sandbox، أو idempotency لدى مزوّد حقيقي؛ الفحص المحلي يختبر التوقيع فقط.
- البوابات المحلية أُعيد تشغيلها على نسخة العمل هذه، لكنها لا تُغني عن بنود `docs/EXTERNAL_ACCEPTANCE_2026-11-29_AR_EN.md`.

## Arabic/English summary

Source-derived facts only: Android 1.1.11 / 1.1.10 / 1.0.11, Windows 1.1.20, five public pages, and an existing payment-gateway integration. The 371-test figure is historical; the current gates are 749 unit tests (742 pass, 0 fail, 7 skipped) on the tree merged with `origin/main`, 41 integration suites, typecheck, lint, build, release consistency, env/payment boundary checks, an 8-page standalone smoke run and an extended in-browser interaction pass. Device, provider, scheduler, signing and deployment checks remain external acceptance items.
