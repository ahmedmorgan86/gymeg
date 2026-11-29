# قائمة القبول الخارجي — 29 نوفمبر 2026

كل بند هنا **UNVERIFIED** في بيئة المراجعة المحلية. لا يُعتبر منجزاً إلا بإرفاق دليل من البيئة المطلوبة. البوابات المحلية (typecheck، lint، unit، integration، build، release:check، smoke) لا تغني عن هذه القائمة.

| # | البند | المطلوب للإثبات | المسؤول | الحالة |
|---:|---|---|---|---|
| 1 | تركيب Android الفعلي | تثبيت Manager 1.1.11 وMembers 1.1.10 وSupport 1.0.11 على جهاز Android 8+، والتحديث فوق الإصدار السابق، وتجربة WebView والكاميرا/الباركود | QA جهاز حقيقي | UNVERIFIED |
| 2 | إشعارات الأجهزة | وصول FCM/WebPush/WhatsApp فعلي على جهاز، مع سجلات مزوّد لا بيانات أعضاء | QA + مزوّد | UNVERIFIED |
| 3 | Windows | تشغيل `GymEG-Windows-x64-1.1.20.exe` وتجربة الصوت/WebView2/Kiosk على جهاز Windows | QA Windows | UNVERIFIED |
| 4 | توقيع APK/EXE | تشغيل `node scripts/verify-android-signatures.mjs` في CI مع JDK، ومطابقة بصمة EXE المنشور | CI/إصدار | UNVERIFIED محلياً؛ CI يملك الأداة |
| 5 | بوابة الدفع sandbox | تنفيذ `npm run verify:payment` محلياً، ثم intent/callback حقيقي بمفاتيح sandbox وتحقق idempotency بدون تحصيل | مالك الدفع | UNVERIFIED |
| 6 | متغيرات الإنتاج | تشغيل `npm run check:env` في بيئة النشر بقيم حقيقية، وتأكيد عدم تكرار الأسرار | نشر | UNVERIFIED |
| 7 | جلسة دعم حقيقية | Supabase فعلي: `support.start` → محاولة كتابة تُرفض → `support.stop`، مع سجل تدقيق | QA Supabase | VERIFIED في الإنتاج (`9ce5522`) |
| 8 | مطابقة النشر | مقارنة commit في Vercel بـ commit المُعتمد، والتحقق من أن `next start` لم يعد مستخدماً | نشر | VERIFIED للـ commit؛ نمط التشغيل غير قابل للرصد خارجياً |
| 9 | cron/Vercel | تشغيل المهام المجدولة في Vercel بـ `CRON_SECRET`، وفحص السجلات | نشر | UNVERIFIED |
| 10 | SEO/a11y بعد النشر | فحص `lang/dir` وLighthouse على الصفحات العامة في النطاق الحقيقي | SEO | UNVERIFIED |

## ملاحظات

- `npm run verify:payment` يختبر التوقيع وHMAC محلياً بمفاتيح مؤقتة؛ لا يتصل بأي مزوّد ولا يثبت قبول Paymob/Fawry/Instapay.
- `npm run smoke` يفحص الصفحات العامة مقابل خادم محلي أو `SMOKE_BASE_URL`؛ لا يثبت محتوى النطاق المنشور.
- لا تُستخدم بيانات أعضاء حقيقية في أي بند من بنود القبول هذه.
- أُصلح `support.stop` في المصدر لإزالة `FOR UPDATE` على جدول التدقيق المُلحق فقط. في الإنتاج على البناء `9ce5522` أعاد `support.start` ثم `support.stop` استجابة 200 مع حدثي `support.started` و`support.ended`، وأعاد `/api/version` نفس الـ SHA؛ البنود 7 و8 بهذا القدر مُثبتة في الإنتاج، وبقية بنود القائمة لم تتغير.
