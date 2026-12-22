import {getPool} from './database';
import {getFirestoreDb,isFirestorePersistence} from './firestore-db';

export interface PlatformLegalSettings{
 company:string;
 support:string;
 terms:string;
 privacy:string;
}

const EMPTY_LEGAL:PlatformLegalSettings={company:'GymEG Platform',support:'',terms:'',privacy:''};

export async function getPlatformLegalSettings():Promise<PlatformLegalSettings>{
 try{
  if(isFirestorePersistence()){
   const snap=await getFirestoreDb().collection('platform_settings').doc('1').get();
   if(!snap.exists)return EMPTY_LEGAL;
   const d=snap.data() as {payload?:Partial<PlatformLegalSettings>}|undefined;
   const p=d?.payload;
   return{
    company:typeof p?.company==='string'&&p.company.trim()?p.company.trim():'GymEG Platform',
    support:typeof p?.support==='string'?p.support.trim():'',
    terms:typeof p?.terms==='string'?p.terms.trim():'',
    privacy:typeof p?.privacy==='string'?p.privacy.trim():'',
   };
  }
  const res=await getPool().query('SELECT payload FROM gymos.platform_settings WHERE id=1');
  const p=(res.rows[0]?.payload??{}) as Partial<PlatformLegalSettings>;
  return{
   company:typeof p.company==='string'&&p.company.trim()?p.company.trim():'GymEG Platform',
   support:typeof p.support==='string'?p.support.trim():'',
   terms:typeof p.terms==='string'?p.terms.trim():'',
   privacy:typeof p.privacy==='string'?p.privacy.trim():'',
  };
 }catch{
  return EMPTY_LEGAL;
 }
}

export interface LegalSection{arTitle:string;enTitle:string;arBody:string;enBody:string;}

export const DEFAULT_TERMS_SECTIONS:LegalSection[]=[
 {
  arTitle:'1. نطاق الخدمة',
  enTitle:'1. Scope of Service',
  arBody:'تقدّم منصة GymEG نظامًا سحابيًا لإدارة الجيمات والنوادي الرياضية (عبر الويب، وتطبيق Windows، وتطبيقات Android للإدارة والأعضاء والدعم) يشمل تسجيل الأعضاء، الاشتراكات، الحضور، التحصيل، التدريب، والمخزون.',
  enBody:'GymEG provides a cloud-based gym and fitness club management platform (via Web, Windows desktop, and Android apps for management, members, and support) covering member records, memberships, attendance, collections, training, and inventory.'
 },
 {
  arTitle:'2. التجربة المجانية والتفعيل المدفوع',
  enTitle:'2. Free Trial & Paid Activation',
  arBody:'تتوفر فترة تجربة مجانية لمدة 14 يومًا للأندية الجديدة المؤهلة. بعد انتهاء التجربة يتوقف النادي (يصبح للقراءة فقط أو معلّقًا) ولا يستمر إلا بعد أن يطلب الشراء من إدارة الأندية. يتم التفعيل المدفوع بإحدى الباقات المعلنة في صفحة الباقات (Basic أو Standard أو Pro، شهريًا أو سنويًا) بعد مراجعة التحويل من قِبل إدارة المنصة.',
  enBody:'Eligible new clubs receive a 14-day free trial. When the trial ends the club stops (read-only or suspended) and only continues after it requests to buy from the club\'s admin screen. Paid activation uses one of the plans published on the Pricing page (Basic, Standard or Pro, monthly or yearly) after GymEG administration verifies the transfer.'
 },
 {
  arTitle:'3. مسؤولية النادي والبيانات',
  enTitle:'3. Club Responsibility & Data Ownership',
  arBody:'كل نادٍ يمتلك مساحة بيانات مستقلة وهو المسؤول عن صحة بيانات أعضائه، وصلاحيات فريق العمل، والالتزام باللوائح المحلية عند تفعيل ميزات اختيارية مثل التعرف على الوجه أو رسائل واتساب/SMS.',
  enBody:'Each club operates an isolated workspace and is responsible for the accuracy of its member records, staff permissions, and local legal compliance when enabling optional features such as face recognition or WhatsApp/SMS messaging.'
 },
 {
  arTitle:'4. الاستخدام المقبول والأمان',
  enTitle:'4. Acceptable Use & Security',
  arBody:'يُحظر محاولة الوصول غير المصرح به إلى بيانات أندية أخرى، أو إساءة استخدام واجهات البرمجة، أو مشاركة حسابات المالكين. يحق لإدارة المنصة تعليق الحسابات المخالفة أو المنتهية اشتراكاتها وفق السياسة المعلنة.',
  enBody:'Unauthorized access to other clubs’ data, API abuse, or sharing owner credentials is prohibited. Platform administration may suspend accounts that violate these terms or have expired licenses.'
 },
 {
  arTitle:'5. المدفوعات الإلكترونية',
  enTitle:'5. Online Payments',
  arBody:'تُنفَّذ المدفوعات الإلكترونية عبر مزوّد الدفع الذي يفعّله النادي أو عبر تحويل InstaPay حسب ما يحدده النادي. لا تحتفظ GymEG ببيانات البطاقة، وتُسجَّل مراجع العمليات والمبالغ وحالتها فقط. أي نزاع على مبلغ أو استرداد تتم مراجعته مع النادي ومزوّد الدفع.',
  enBody:'Online payments are processed through the payment provider the club enables or by InstaPay transfer as the club configures. GymEG does not store card data; only transaction references, amounts and status are recorded. Amount disputes or refunds are reviewed with the club and the payment provider.'
 },
 {
  arTitle:'6. الإرسال التلقائي عبر واتساب',
  enTitle:'6. Automatic WhatsApp Sending',
  arBody:'يتيح النظام إرسال رسائل واتساب تلقائية من رقم النادي بعد ربطه، وفق قواعد يحددها النادي (ترحيب، تجديد، ميلاد، غياب وغيرها). النادي هو المسؤول عن الحصول على موافقة الأعضاء على الاستلام، وعن دقة النصوص وأوقات الإرسال، وعن الالتزام بسياسات واتساب. يمكن للأعضاء إيقاف الاستلام، ويلتزم النادي بتسجيل ذلك.',
  enBody:'The system can send automatic WhatsApp messages from the club number once it is linked, using rules the club configures (welcome, renewal, birthday, absence and more). The club is responsible for obtaining member consent, for message content and timing, and for complying with WhatsApp policies. Members may opt out, and the club must record that choice.'
 },
 {
  arTitle:'7. طلبات الدعم',
  enTitle:'7. Support Requests',
  arBody:'تُقدَّم طلبات الدعم من حساب النادي عبر بوابة الدعم، ويُتابع كل طلب بحالته وردّه. زمن الاستجابة يعتمد على باقة الدعم المتفق عليها مع إدارة المنصة.',
  enBody:'Support requests are raised from the club account through the support portal, and each request is tracked with its status and replies. Response times depend on the support arrangement agreed with GymEG administration.'
 },
 {
  arTitle:'8. التعديلات والدعم',
  enTitle:'8. Updates & Support',
  arBody:'قد تقوم إدارة GymEG بتحديث هذه الشروط أو خصائص النظام لتحسين الأمان والأداء. يمكنك التواصل مع الدعم الفني عبر صفحة طلبات الدعم أو قنوات التواصل المعتمدة لدى المنصة.',
  enBody:'GymEG may update these terms or system features to improve security and reliability. You can reach support through the support-requests portal or official platform contact channels.'
 },
 {
  arTitle:'9. الإلغاء والاسترداد وبيانات النادي',
  enTitle:'9. Cancellation, Refunds & Club Data',
  arBody:'يحق للنادي استرداد كامل المبلغ خلال 7 أيام من أول دفعة مدفوعة بعد التجربة المجانية. بعد انقضاء 7 أيام لا يُسترد مبلغ فترة الترخيص المدفوعة. يمكن إلغاء التجديد في أي وقت، ويستمر الترخيص حتى نهاية الفترة المدفوعة. عند التعليق أو انتهاء الترخيص تُحفظ بيانات النادي 30 يومًا ليتمكن من العودة وتصديرها.',
  enBody:'A club may receive a full refund within 7 days of its first paid payment after the free trial. After those 7 days the paid license period is not refundable. Renewal can be cancelled at any time and the license runs to the end of the paid period. After suspension or expiry the club data is kept for 30 days so the club can return and export it.'
 },
 {
  arTitle:'10. الجهة المقدِّمة للخدمة والقانون الواجب التطبيق',
  enTitle:'10. Operator & Governing Law',
  arBody:'تُقدَّم الخدمة من «GymEG Platform»، الإسكندرية، مصر. تخضع هذه الشروط لقوانين جمهورية مصر العربية، وتختص محاكم الإسكندرية بنظر أي نزاع ينشأ عنها.',
  enBody:'The service is provided by GymEG Platform, Alexandria, Egypt. These terms are governed by the laws of the Arab Republic of Egypt, and the courts of Alexandria have jurisdiction over any dispute arising from them.'
 },
 {
  arTitle:'11. التواصل',
  enTitle:'11. Contact',
  arBody:'للاستفسارات حول هذه الشروط أو الخدمة، تواصل مع إدارة GymEG على واتساب أو الهاتف: 01097905455.',
  enBody:'For questions about these terms or the service, contact GymEG administration on WhatsApp or phone: 01097905455.'
 }
];

export const DEFAULT_PRIVACY_SECTIONS:LegalSection[]=[
 {
  arTitle:'1. البيانات التي يتم جمعها',
  enTitle:'1. Data We Collect',
  arBody:'نجمع بيانات حسابات الإدارة (الاسم، البريد الإلكتروني، الدور، الفروع)، وبيانات أعضاء النادي التي يسجلها النادي (الاسم، رقم الهاتف، الاشتراك، الحضور، المدفوعات، القياسات، والصور أو بصمة الوجه الاختيارية بموافقة العضو)، إضافةً إلى رموز الإشعارات (FCM / Web Push) عند تفعيلها.',
  enBody:'We process staff account details (name, email, role, branches), member records entered by the club (name, phone, memberships, attendance, payments, measurements, and optional photos/face templates with member consent), and push notification tokens (FCM / Web Push) when enabled.'
 },
 {
  arTitle:'2. كيفية استخدام البيانات',
  enTitle:'2. How We Use Data',
  arBody:'تُستخدم البيانات حصرًا لتشغيل خدمات إدارة النادي، وبوابة العضو، وتسجيل الحضور، وإرسال التنبيهات المطلوبة، وحماية الحسابات ومنع الاحتيال. لا تقوم GymEG ببيع البيانات الشخصية لأي طرف ثالث.',
  enBody:'Data is used strictly to operate club management, the member portal, attendance tracking, requested notifications, and account security/fraud prevention. GymEG never sells personal data to third parties.'
 },
 {
  arTitle:'3. عزل البيانات وأمانها',
  enTitle:'3. Data Isolation & Security',
  arBody:'بيانات كل نادٍ معزولة منطقيًا حسب معرّف النادي، وتُشفّر الاتصالات عبر HTTPS، كما تُحفظ كلمات المرور وأسرار التكامل باستخدام آليات تجزئة وتشفير معتمدة.',
  enBody:'Each club’s data is logically isolated by tenant ID. All traffic is encrypted over HTTPS, and passwords and integration secrets are stored using industry-standard hashing and encryption.'
 },
 {
  arTitle:'4. الأذونات في تطبيقات الموبايل',
  enTitle:'4. Mobile App Permissions',
  arBody:'قد تطلب تطبيقات Android إذن الكاميرا (لمسح كروت QR/الباركود أو التحقق بالوجه) وإذن الإشعارات (لتنبيهات الدعم والرسائل). تُستخدم هذه الأذونات داخل الوظيفة المحددة فقط.',
  enBody:'The Android apps may request Camera permission (for QR/barcode card scanning or face verification) and Notification permission (for support and message alerts). Permissions are used solely for those features.'
 },
 {
  arTitle:'5. الاحتفاظ بالبيانات وحقوقك',
  enTitle:'5. Data Retention & Your Rights',
  arBody:'يحتفظ النادي ببياناته طوال فترة الاشتراك النشط ويمكنه تصديرها أو أرشفتها، وتُحفظ بياناته 30 يومًا بعد التعليق أو انتهاء الترخيص ليتمكن من العودة. للأعضاء حق طلب مراجعة بياناتهم أو تصحيحها أو حذفها عبر إدارة النادي التابعين له.',
  enBody:'Clubs retain their records while active and may export or archive them; data is kept for 30 days after suspension or license expiry so the club can return. Members may request access, correction, or deletion of their records through their club administration.'
 },
 {
  arTitle:'6. المدفوعات الإلكترونية',
  enTitle:'6. Online Payments',
  arBody:'عند الدفع الإلكتروني تُعالَج بيانات البطاقة لدى مزوّد الدفع، ولا تمر عبر خوادم GymEG. نحتفظ بمرجع العملية والمبلغ والحالة وحساب العضو المرتبط بها لأغراض المحاسبة والمطابقة.',
  enBody:'For online payments, card details are processed by the payment provider and do not pass through GymEG servers. We keep the transaction reference, amount, status and the related member account for accounting and reconciliation.'
 },
 {
  arTitle:'7. الإرسال عبر واتساب',
  enTitle:'7. WhatsApp Messaging',
  arBody:'عند تفعيل الإرسال التلقائي، يُستخدم رقم هاتف العضو لإرسال رسائل النادي عبر رقم واتساب الذي يربطه النادي. يمكن للعضو طلب إيقاف الرسائل من ناديه، ويُحفظ اختياره ويُحترم قبل كل إرسال.',
  enBody:'When automatic sending is enabled, the member phone number is used to deliver the club messages through the WhatsApp number the club links. A member may ask their club to stop messages; that choice is stored and honoured before every send.'
 }
];
