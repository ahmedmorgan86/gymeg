"use client";
import Image from 'next/image';
import {usePublicTheme} from '../use-public-theme';
import Link from 'next/link';
import {useEffect,useRef} from 'react';
import type {LucideIcon} from 'lucide-react';
import {Activity,ArrowUpRight,Bell,BellRing,BarChart3,Briefcase,Building2,CalendarClock,CalendarDays,Check,CreditCard,Database,Dumbbell,Globe,Languages,LayoutDashboard,LifeBuoy,Lock,Megaphone,MessageCircle,Monitor,Music2,Package,QrCode,Receipt,ScanLine,Settings,ShieldCheck,Smartphone,Trophy,UserPlus,Users,Wallet,Zap,Sun,Moon} from 'lucide-react';
import PublicFx from '../public-fx';
import PublicMeasurement from '../public-measurement';
import styles from '../public-site.module.css';
import PublicMobileNav from '../public-mobile-nav';
import {keepUnits} from '../lib/number-text';
import SiteBadge from '../site-badge';
import own from './features.module.css';
import PublicAssistantEmbed from '../public-assistant-embed';
import FeaturesTrialBar from './features-trial-bar';

// The assistant widget hides its floating button on a phone; these two entries are how the panel
// opens there. Same contract as the landing page.
function openAssistant(){const w=window as unknown as {gymegAssistantOpen?:()=>void};if(typeof w.gymegAssistantOpen==='function')w.gymegAssistantOpen();}


type Feature={icon:LucideIcon;ar:string;en:string;bodyAr:string;bodyEn:string;arPoints:string[];enPoints:string[]};
type Group={id:string;tagAr:string;tagEn:string;titleAr:string;titleEn:string;leadAr:string;leadEn:string;items:Feature[];tryIt:'button'|'link'};
const f=(icon:LucideIcon,ar:string,en:string,bodyAr:string,bodyEn:string,arPoints:string[],enPoints:string[]):Feature=>({icon,ar,en,bodyAr,bodyEn,arPoints,enPoints});

const groups:Group[]=[
 {id:'owner',tryIt:'button',tagAr:'لصاحب النادي والمدير',tagEn:'For owners and managers',titleAr:'كل تشغيل النادي في مكان واحد',titleEn:'The whole club operation in one place',leadAr:'من ملف العضو إلى التقرير النهائي: اشتراكات، حضور، تحصيل، مخزون، فريق وتقارير، بصلاحيات محددة لكل شخص.',leadEn:'From the member record to the final report: memberships, attendance, collections, stock, staff and reports, with permissions set per person.',items:[
  f(Users,'الأعضاء وملفاتهم','Members and profiles','ملف واحد لكل عضو يجمع بياناته واشتراكه وحضوره ومدفوعاته، وبحث فوري من أي شاشة.','One record per member tying contact details, membership, attendance and payments together, with instant search from any screen.',['صورة العضو ورقم عضوية تسلسلي وكارت بباركود وQR','هاتف أساسي وإضافي وبيانات اتصال','قياسات ومتابعة صحية اختيارية بموافقة العضو','أرشفة العضو مع الاحتفاظ بسجله كاملًا','بحث شامل بالاسم أو الهاتف أو الكارت أو الرقم أو الحالة'],['Member photo, sequential membership number and a card with barcode and QR','Primary and secondary phone numbers and contact details','Optional measurements and health tracking with the member’s consent','Archive a member while keeping the full record','Global search by name, phone, card, number or status']),
  f(CalendarDays,'الاشتراكات والتجديد','Memberships and renewals','باقات بأسعار وفترات وحدود زيارات تحددها أنت، مع تجديد وتجميد وإلغاء تجديد لم يبدأ بعد.','Packages with the prices, periods and visit limits you set, plus renewals, freezes and cancelling a renewal that has not started.',['باقات شهرية وسنوية ودائمة بحدود زيارات','تجميد واستئناف مع تسجيل السبب','تجديد مسبق يبدأ بعد انتهاء الفترة الحالية','إلغاء تجديد غير مدفوع وغير مستخدم بسبب مسجل','سجل كامل لكل فترة سابقة للعضو'],['Monthly, annual and perpetual packages with visit limits','Freeze and resume with a recorded reason','An early renewal that starts after the current period ends','Cancel an unpaid, unused renewal with a logged reason','A full record of every previous membership period']),
  f(ScanLine,'الحضور والدخول','Attendance and entry','تسجيل دخول وخروج بعدة طرق، وعدّاد متواجدين واحد يظهر في الإدارة وتطبيق العضو.','Check-in and check-out several ways, with one live “currently inside” count shown in management and the member app.',['باركود وQR وسيريال كارت','تسجيل من الموبايل ثم مزامنة عند عودة الإنترنت','بطاقة العضو تظهر لحظة التأكيد','إعادة دخول في نفس اليوم','منع الدخول عند انتهاء أو تجميد الاشتراك','تسجيل بالوجه اختياري وبموافقة العضو'],['Barcode, QR and card serial entry','Record attendance on the phone, then sync when the connection returns','The member pass appears at the moment of confirmation','Same-day re-entry','Block entry when the membership is expired or frozen','Optional face check-in with the member’s consent']),
  f(Wallet,'التحصيل والخزنة','Collections and the cash desk','سجل مالي لكل عضو، وخزنة يومية تُقفل بفرق واضح.','A financial record for every member, and a daily cash desk that closes with a clear difference.',['نقدي وبطاقة وتحويل، مع مدفوعات جزئية وخصومات','فواتير ومستحقات وديون لكل عضو','مصروفات وعهد شيفت','إقفال يومي يوضح المتوقع والفعلي والفرق','كل حركة مربوطة بالعضو والفرع والمستخدم'],['Cash, card and transfer, with partial payments and discounts','Invoices, balances and debts for each member','Expenses and shift cash','A daily close showing expected, actual and the difference','Every transaction tied to the member, branch and user']),
  f(BarChart3,'التقارير والتصدير','Reports and exports','تقارير فترات وفروع للتحصيل والحضور والاشتراكات والمخزون، تُصدَّر Excel أو HTML/PDF.','Period and branch reports for collections, attendance, memberships and stock, exported to Excel or HTML/PDF.',['تصفية بالفترة والفرع','تصدير Excel وHTML وPDF','حدود واضحة للطلب الواحد: 366 يومًا و50 ألف حدث و10 آلاف صف','سجل نشاط لكل عملية'],['Filter by period and branch','Export to Excel, HTML and PDF','Clear per-request limits: 366 days, 50,000 events, 10,000 detail rows','An activity log entry for every operation']),
  f(Building2,'الفروع والصلاحيات','Branches and permissions','مالك ومدير واستقبال، وصلاحيات مرتبطة بالفرع لا بالحساب فقط.','Owner, manager and reception roles, with permissions tied to the branch and not only to the account.',['مساحة بيانات مستقلة لكل نادي','الاستقبال للقراءة افتراضيًا والكتابة بمنح صريح من المالك','المدير يدير الفروع المسندة إليه فقط','دعوة موظف بكود من المالك','منصة إدارة النوادي منفصلة عن مساحة النادي'],['A separate data workspace for every club','Reception is read-only by default; writes need an explicit owner grant','A manager runs only the branches assigned to them','Invite a staff member with a code from the owner','Platform administration is separate from the club workspace']),
  f(Zap,'متابعة الاشتراكات — Pulse','Membership follow-up — Pulse','قائمة متابعة تُبنى تلقائيًا: من ينتهي قريبًا، من غاب، ومن تأخر في السداد، مع سبب واضح لكل حالة.','A follow-up queue built automatically: who is ending soon, who has gone quiet, who is behind on payment, each with a clear reason.',['تقييم تلقائي عند فتح الشاشة','اعتماد العنصر يجهّز رسالة واتساب للعضو','رسالة واحدة لكل رقم في اليوم','تنبيه يومي للمالك عند وجود متابعات جديدة','لا خصم ولا تجديد تلقائي بدون قرارك'],['Automatic evaluation when the screen opens','Approving an item prepares a WhatsApp message to the member','One message per phone number per day','A daily owner alert when new follow-ups exist','No automatic charge or renewal without your decision']),
  f(Dumbbell,'التدريب والحصص','Training and classes','برامج حديد وكارديو ومرنة، وحصص أسبوعية بسعة وحجوزات.','Strength, cardio and flexible programs, plus weekly classes with capacity and bookings.',['بناء برنامج بتمارين وتكرارات لكل عضو','متابعة تنفيذ العضو لتمارينه','جدول حصص بسعة وحضور وحجوزات وانتظار','مدربون خارجيون ونسب وتسويات'],['Build a program of exercises and reps for each member','Track the member’s completed workouts','A class schedule with capacity, attendance, bookings and waiting list','External coaches with commissions and settlements']),
  f(Package,'المتجر والمخزون','Store and stock','بيع مكملات من داخل النظام، والمخزون يخصم مع كل عملية.','Sell supplements from inside the system, with stock deducted on every sale.',['منتجات بصور وأسعار','دفعات وتواريخ صلاحية','حد أدنى وتنبيه نقص','بيع ومرتجع وفاتورة','استلام من الموردين بتكلفة'],['Products with images and prices','Batches and expiry dates','Minimum level and a low-stock alert','Sales, returns and receipts','Supplier receiving with cost']),
  f(Briefcase,'الموظفون والرواتب','Staff and payroll','حضور الفريق وإجازاته ورواتبه وشيفتاته داخل مساحة النادي.','Staff attendance, leave, payroll and shifts inside the club workspace.',['حضور وانصراف الفريق','إجازات وأرصدة','مسير رواتب شهري','شيفتات وتسليم عهدة'],['Staff check-in and check-out','Leave requests and balances','A monthly payroll run','Shifts and cash handover']),
  f(Trophy,'المجتمع والمسابقات','Community and competitions','مساحة داخل تطبيق العضو للمنشورات والمسابقات والإنجازات.','A space inside the member app for posts, competitions and achievements.',['منشورات النادي والأعضاء','مسابقات بنتائج وترتيب','إنجازات وشارات للعضو','إشعار بعدد الرسائل غير المقروءة'],['Club and member posts','Competitions with results and standings','Member achievements and badges','An unread counter on the section']),
  f(Settings,'الهوية والإعدادات والنسخ','Branding, settings and backups','شعار النادي وألوانه، فروع، استيراد من ملفات، ونسخ احتياطي واستعادة.','Club logo and colours, branches, import from files, and backup and restore.',['شعار النادي وألوان الواجهة','إعدادات الفروع','استيراد أعضاء واشتراكات ومدفوعات من CSV/JSON/XLSX','نسخ احتياطي واستعادة بصلاحيات'],['Club logo and interface colours','Branch settings','Import members, memberships and payments from CSV/JSON/XLSX','Backup and restore under permissions'])
 ]},
 {id:'staff',tryIt:'button',tagAr:'للاستقبال والفريق',tagEn:'For reception and staff',titleAr:'يوم عمل أسرع على الاستقبال',titleEn:'A faster day at reception',leadAr:'شاشات مختصرة لمن يقف على الباب: تسجيل عضو، تحصيل، حضور، ومحادثة العضو، بدون الوصول إلى ما لا يخصه.',leadEn:'Focused screens for the person at the door: register a member, collect, check in, and answer the member, without access to what is not theirs.',items:[
  f(LayoutDashboard,'ابدأ يومك','Start your day','شاشة واحدة تلخّص ما يحتاج انتباهك: تجديدات ومستحقات وحضور اليوم.','One screen that summarises what needs attention: renewals, balances and today’s attendance.',['أولويات اليوم في أعلى الشاشة','انتقال مباشر إلى ملف العضو','إشعارات الطلبات والرسائل'],['Today’s priorities at the top','Jump straight into the member record','Notifications for requests and messages']),
  f(UserPlus,'تسجيل عضو وتحصيل في شاشة واحدة','Register and collect on one screen','من إدخال العضو إلى أول تحصيل بدون تنقل بين صفحات، مع إظهار الرمز المؤقت للعضو.','From entering the member to the first payment without moving between screens, and the member’s temporary PIN shown to you.',['إضافة سريعة ببيانات أساسية','اختيار الباقة وتحصيل أول دفعة','إظهار الرمز المؤقت والكارت فورًا'],['Quick entry with essential details','Choose the package and take the first payment','Show the temporary PIN and the pass immediately']),
  f(ScanLine,'حضور سريع عند الباب','Fast check-in at the door','امسح الكارت أو اكتب الرقم وسجّل الدخول في ثانية.','Scan the card or type the number and check the member in within a second.',['بحث بالكارت أو الهاتف أو الرقم','تأكيد حالة الاشتراك قبل الدخول','نداء صوتي للعضو من تطبيق ويندوز'],['Search by card, phone or number','Membership status confirmed before entry','Call the member by voice from the Windows app']),
  f(MessageCircle,'رسائل الأعضاء','Member messages','محادثة داخلية مع العضو تظهر في مركز إشعاراته، ويجيبها الفريق من مساحة النادي.','An in-app conversation with the member that lands in their notification centre and is answered by staff from the club workspace.',['رد على رسالة العضو من مساحة النادي','سجل المحادثة محفوظ','إشعار للفريق عند وصول رسالة'],['Reply to the member from the club workspace','The conversation history is kept','The team is notified when a message arrives']),
  f(Activity,'سجل النشاط','Activity log','كل عملية مسجلة بمن نفّذها ومتى ومن أي فرع.','Every operation recorded with who did it, when, and from which branch.',['سجل قابل للتصفح والتصدير','تتبع التعديلات والحذف','مفيد عند تسليم الشيفت'],['A log you can browse and export','Tracks edits and deletions','Useful at shift handover']),
  f(ShieldCheck,'صلاحيات تحمي كل شاشة','Permissions on every screen','الفريق يرى ما يحتاجه فقط، والقرار على الخادم لا في المتصفح.','The team sees only what it needs, and the decision is made on the server, not in the browser.',['الاستقبال للقراءة افتراضيًا','منح صريح للتسجيل والتحصيل','منع الشاشات المالية والإدارية عن غير المصرح'],['Reception is read-only by default','Explicit grants for registration and collection','Financial and admin screens blocked for anyone not authorised'])
 ]},
 {id:'member',tryIt:'button',tagAr:'للعضو',tagEn:'For members',titleAr:'تطبيق واحد للعضو يعرض كل ما يخصه',titleEn:'One member app that shows everything about them',leadAr:'العضو يدخل برقم هاتفه ورمز من النادي، ويرى اشتراكه وكارته وحضوره وبرنامجه وفواتيره.',leadEn:'The member signs in with their phone number and a PIN from the club, and sees their membership, pass, attendance, program and invoices.',items:[
  f(Smartphone,'تطبيق عضو مستقل','A separate member app','دخول برقم الهاتف ورمز مؤقت من النادي، مع تغيير إجباري للرمز عند أول دخول.','Sign-in with the phone number and a temporary PIN from the club, with a forced PIN change on first use.',['تثبيت على أندرويد، أو إضافته من Safari على iPhone','دخول بالهاتف والرمز','تغيير الرمز عند أول دخول'],['Install on Android, or from Safari on iPhone','Sign in with the phone number and PIN','Change the PIN on first sign-in']),
  f(QrCode,'الكارت الرقمي','Digital pass','كارت العضو بباركود وQR جاهز للمسح عند الباب.','The member pass with barcode and QR, ready to scan at the door.',['QR وباركود على الشاشة','حالة العضوية والفرع','يعمل من الموبايل مباشرة'],['QR and barcode on screen','Membership status and branch','Works straight from the phone']),
  f(CalendarDays,'اشتراكي','My membership','الباقة والأيام المتبقية والزيارات المتاحة.','The package, remaining days and available visits.',['الفترة الحالية وتاريخ الانتهاء','الزيارات المستخدمة والمتبقية','تفاصيل الباقة'],['The current period and end date','Visits used and remaining','Package details']),
  f(Activity,'حضوري','My attendance','ملخص آخر 7 أيام وسجل الزيارات كامل.','A last-seven-days summary and the full visit history.',['ملخص الأسبوع','سجل الزيارات','عدد المتواجدين في الفرع تقديريًا'],['Weekly summary','Visit history','An estimate of who is currently in the branch']),
  f(CalendarClock,'حصصي وحجوزاتي','My classes and bookings','الحجز القادم وجدول الحصص المتاحة.','The next booking and the schedule of available classes.',['عرض الحجز القادم','حجز الحصص المتاحة','السياسة تحددها أنت'],['See the next booking','Book available classes','You set the booking policy']),
  f(Dumbbell,'برنامجي وقياساتي','My program and measurements','تمارين العضو اليومية وتقدم القياسات.','The member’s daily workouts and measurement progress.',['برنامج التدريب بأيامه','تسجيل تنفيذ التمارين','قياسات الجسم ومتابعة التقدم'],['The training program by day','Logging completed exercises','Body measurements and progress']),
  f(Wallet,'فواتيري ومدفوعاتي','My invoices and payments','المستحق والمدفوع وسجل الفواتير.','What is due, what is paid, and the invoice history.',['رصيد الفواتير المتبقي','سجل المدفوعات','الدفع الإلكتروني عند تفعيله'],['The remaining invoice balance','Payment history','Online payment when enabled']),
  f(Trophy,'المجتمع والإنجازات','Community and achievements','منشورات النادي والمسابقات والإنجازات.','Club posts, competitions and achievements.',['منشورات وتفاعل','ترتيب المسابقات','إنجازاتي'],['Posts and interaction','Competition standings','My achievements']),
  f(MessageCircle,'محادثة النادي','Chat with the club','رسالة مباشرة لفريق النادي من داخل التطبيق.','A direct message to the club team from inside the app.',['إرسال رسالة للاستقبال','متابعة الردود','إشعار عند الرد'],['Message the front desk','Follow the replies','Notified when the club answers']),
 ]},
 {id:'channels',tryIt:'link',tagAr:'التواصل والأتمتة',tagEn:'Communication and automation',titleAr:'رسائل تخرج من النظام لا من دفتر',titleEn:'Messages that leave the system, not a notebook',leadAr:'واتساب بقواعد، نداءات صوتية، وإشعارات على الموبايل، مربوطة ببيانات العضو الحقيقية.',leadEn:'Rule-based WhatsApp, voice announcements and mobile notifications, tied to the real member record.',items:[
  f(MessageCircle,'واتساب تلقائي بقواعد','Automated WhatsApp rules','اربط رقم النادي مرة واحدة، وحدد القواعد فتُرسل الرسائل تلقائيًا لمن وافق على الاستلام.','Link the club number once, set the rules, and messages go out automatically to members who opted in.',['ترحيب وتجديد وميلاد وغياب وقواعد أخرى','قوالب جاهزة قابلة للتعديل','إرسال يدوي بقالب من ملف العضو'],['Welcome, renewal, birthday, absence and more','Ready templates you can edit','Manual send with a template from the member record']),
  f(Megaphone,'نداءات صوتية مجدولة','Scheduled voice announcements','نداء للعضو من الاستقبال، أو نداء مجدول بوقت النادي.','Call the member from reception, or schedule an announcement at club time.',['نداء فوري من الاستقبال','جدولة نداءات','خفض صوت الموسيقى أثناء النداء'],['An immediate call from reception','Schedule announcements','Music volume drops during the announcement']),
  f(BellRing,'إشعارات على الموبايل والويب','Mobile and web notifications','إشعارات التطبيقات والويب داخل النظام، وفتح الشاشة المناسبة عند الضغط.','App and web push inside the system, opening the right screen when tapped.',['إشعار تجديد ورسالة وطلب','تسجيل الجهاز تلقائيًا','فتح الشاشة المناسبة عند الضغط'],['Renewal, message and request notifications','The device registers automatically','Opens the relevant screen when tapped']),
  f(Bell,'مركز إشعارات داخل التطبيق','In-app notification centre','كل ما يحتاج انتباهك في مكان واحد.','Everything that needs your attention in one place.',['طلبات الدعم والرسائل','تنبيهات المستحقات','عدّاد غير مقروء'],['Support requests and messages','Balance alerts','An unread counter']),
  f(Music2,'موسيقى النادي','Club music','موسيقى محلية داخل التطبيق، ومنصات الموسيقى الرسمية في نافذة منفصلة.','Local music inside the app, and official music platforms in a separate window.',['موسيقى محلية لكل فرع','فتح منصة الموسيقى الرسمية','خفض الصوت عند النداء'],['Local music per branch','Open the official music platform','Volume drops during announcements'])
 ]},
 {id:'apps',tryIt:'link',tagAr:'التطبيقات',tagEn:'The apps',titleAr:'نفس النظام على كل جهاز تستخدمه',titleEn:'The same system on every device you use',leadAr:'الويب، ويندوز، ثلاثة تطبيقات أندرويد، وiPhone من Safari. كلها على نفس الحساب ونفس الصلاحيات.',leadEn:'Web, Windows, three Android apps, and iPhone through Safari. All on the same account and the same permissions.',items:[
  f(Monitor,'الويب','Web','كل النظام من المتصفح بدون تثبيت.','The whole system in the browser, with nothing to install.',['يعمل على أي متصفح حديث','نفس الحساب والصلاحيات','لا يحتاج تثبيت'],['Works in any modern browser','The same account and permissions','Nothing to install']),
  f(Monitor,'تطبيق ويندوز','Windows app','تطبيق سطح مكتب للاستقبال والإدارة.','A desktop app for reception and management.',['أدوات سطح المكتب والنسخ الاحتياطي المحلي','النداءات الصوتية والموسيقى','تنبيهات ويندوز والتسجيل من داخل التطبيق'],['Desktop tools and local backups','Voice announcements and music','Windows notifications and sign-in inside the app']),
  f(Smartphone,'تطبيقات أندرويد الثلاثة','Three Android apps','إدارة، أعضاء، ودعم، كل واحد بحسابه ودوره.','Management, members and support, each with its own account and role.',['تطبيق الإدارة للفريق','تطبيق الأعضاء للعضو','تطبيق الدعم لصاحب المنصة'],['The management app for the team','The members app for members','The support app for the platform owner']),
  f(Globe,'iPhone عبر Safari','iPhone through Safari','نسخة ويب قابلة للتثبيت على الشاشة الرئيسية.','An installable web app you add to the home screen.',['تثبيت من Safari','نفس مزايا تطبيق العضو','لا يحتاج App Store'],['Install from Safari','The same features as the member app','No App Store needed']),
  f(Languages,'عربي وإنجليزي ووضع ليلي','Arabic, English and dark mode','الواجهة بالعربية أو الإنجليزية، مع وضع نهاري وليلي.','The interface in Arabic or English, with light and dark modes.',['تبديل اللغة','وضع نهاري/ليلي','نفس الحساب على كل الأجهزة'],['Switch language','Light and dark mode','The same account across devices'])
 ]},
 {id:'data',tryIt:'link',tagAr:'البيانات والأمان',tagEn:'Data and security',titleAr:'بياناتك معزولة ومحمية',titleEn:'Your data, isolated and protected',leadAr:'كل نادٍ في مساحة مستقلة، والصلاحيات تُفحص على الخادم، والنسخ الاحتياطي يعمل يوميًا.',leadEn:'Every club sits in its own workspace, permissions are checked on the server, and backups run daily.',items:[
  f(Building2,'بيانات كل نادي معزولة','Every club isolated','نادٍ واحد لا يرى بيانات نادٍ آخر.','One club cannot see another club’s data.',['فصل على مستوى قاعدة البيانات','صلاحيات صفوف على كل جدول','لا خلط بين النوادي في التقارير'],['Separation at the database level','Row-level policies on every table','No mixing between clubs in reports']),
  f(ShieldCheck,'الصلاحيات على الخادم','Server-side permissions','كل طلب يتحقق من الصلاحية على الخادم، لا في المتصفح.','Every request checks the permission on the server, not in the browser.',['تحقق على كل طلب','جلسات موقعة','حدود معدل على نقاط الدخول الحساسة'],['Checked on every request','Signed sessions','Rate limits on sensitive endpoints']),
  f(Database,'نسخ احتياطي واستعادة','Backup and restore','نسخة احتياطية يومية مشفرة، وتصدير كامل واستعادة بصلاحيات.','An encrypted daily backup, plus full export and permissioned restore.',['نسخة يومية مشفرة','تصدير كامل بصيغة JSON','استعادة يتحكم بها المالك'],['An encrypted daily backup','A full JSON export','Owner-controlled restore']),
  f(Activity,'سجل نشاط لا يُعدّل','An append-only activity log','سجل تاريخي للعمليات الحساسة لا يُعدّل ولا يُحذف.','A historical record of sensitive operations that cannot be edited or deleted.',['لا تعديل ولا حذف للسجل','تصفح وتصدير','كل حدث مربوط بالمستخدم'],['The log cannot be edited or deleted','Browse and export','Every event tied to its user']),
  f(LifeBuoy,'جلسات دعم للقراءة فقط','Read-only support sessions','فريق الدعم يرى المشكلة دون أن يغيّر تشغيل النادي.','Support sees the problem without changing club operations.',['وصول مقيد بالقراءة','لا عمليات كتابة أثناء الجلسة','كل جلسة مسجلة'],['Access limited to reading','No writes during the session','Every session is recorded']),
  f(Users,'لقطات ببيانات توضيحية','Captures use demonstration data','لقطات الموقع والتطبيقات ببيانات توضيحية فقط.','Screenshots on the site and in the apps use demonstration data only.',['لا بيانات عملاء في التسويق','معاينة تطبيق العضو ببيانات وهمية','اللقطات ببيانات توضيحية ولا تحمل سجلات عملاء'],['No customer data in marketing','A member-app preview with fictional records','The captures use demonstration data and carry no customer records'])
 ]},
 {id:'buy',tryIt:'link',tagAr:'التجربة والشراء',tagEn:'Trial and purchase',titleAr:'جرّب على ناديك ثم اختر باقتك',titleEn:'Try it on your club, then pick a plan',leadAr:'تجربة 30 يومًا بالنظام الكامل، ثم باقة ⁦Basic⁩ أو ⁦Standard⁩ أو ⁦Pro⁩ بالأسعار المعلنة. لا تحصيل تلقائي.',leadEn:'A 30-day trial on the full system, then a Basic, Standard or Pro plan at the published prices. No automatic charge.',items:[
  f(CalendarClock,'تجربة 30 يومًا','A 30-day trial','نفس النظام الكامل بنادٍ مستقل وبياناتك أنت.','The full system in an independent club with your own data.',['فرع واحد و1000 عضو و5 موظفين','30 يومًا من التفعيل','بدون تحصيل تلقائي'],['One branch, 1,000 members, 5 staff','30 days from activation','No automatic charge']),
  f(Receipt,'التفعيل بباقة معلنة','Activation on a published plan','⁦Basic⁩ أو ⁦Standard⁩ أو ⁦Pro⁩، شهريًا أو سنويًا.','Basic, Standard or Pro, monthly or yearly.',['ترخيص شهري أو سنوي','الأسعار في صفحة الباقات','طلب التفعيل من حساب النادي'],['Monthly or yearly licence','Prices on the Pricing page','Request activation from the club account']),
  f(CreditCard,'التحويل والدفع','Transfer and payment','تحويل InstaPay، أو عرض سعر وتحويل بنكي بمراجعة.','InstaPay transfer, or a quotation and bank transfer under review.',['InstaPay','عرض سعر وتحويل مع مراجعة'],['InstaPay','Quotation and transfer with review']),
  f(LifeBuoy,'دعم فني وتطبيق دعم','Support app and requests','طلبات من حساب النادي وتطبيق دعم مستقل لصاحب المنصة.','Requests from the club account, and a separate support app for the platform owner.',['تذكرة من حساب النادي','متابعة الحالة والرد','تطبيق دعم مستقل'],['A ticket from the club account','Status tracking and replies','A separate support app']),
  f(Lock,'بعد انتهاء الترخيص','After the licence ends','قراءة وتصدير متاحان، والكتابة تتوقف.','Reading and export stay available; writing stops.',['قراءة وتصدير متاحان','الكتابة والاستعادة متوقفة','البيانات تبقى كما هي'],['Reading and export stay available','Writing and restore stop','The data stays intact'])
 ]}
];

const shots:{src:string;srcEn?:string;w:number;h:number;ar:string;en:string}[]=[
 {src:'/images/app-members.webp',w:1280,h:720,ar:'الأعضاء والاشتراكات',en:'Members and memberships'},
 {src:'/images/app-reports-private.webp?v=20261029-gymeg-r2',w:1440,h:1000,ar:'التقارير والتحصيل',en:'Reports and collections'}
];
const phones=[
 {src:'/images/member-app-home.webp',ar:'الرئيسية والاشتراك',en:'Home and membership'},
 {src:'/images/member-app-pass.webp',ar:'كارت الدخول QR',en:'Entry pass QR'},
 {src:'/images/member-app-subscription.webp',ar:'تفاصيل الاشتراك',en:'Membership details'},
 {src:'/images/member-app-attendance.webp',ar:'سجل الحضور',en:'Attendance history'}
];

export default function FeaturesSite({en}:{en:boolean}){
 const [theme,setTheme]=usePublicTheme();
 const root=useRef<HTMLElement>(null);
 // Every string on this page goes through t, so the unit rule lives here: a figure never ends a
 // line away from its unit (366 days, 50 thousand events, 30 days), the same rule the hero uses.
 const t=(ar:string,english:string)=>keepUnits(en?english:ar);
 // One trial destination on this page: the hero CTA, the bar and the group lines all open it.
 const trialHref=en?'/sign-in?lang=en&register=1':'/sign-in?register=1';
 useEffect(()=>{const html=document.documentElement;const before={lang:html.lang,dir:html.dir};html.lang=en?'en':'ar';html.dir=en?'ltr':'rtl';return()=>{html.lang=before.lang;html.dir=before.dir;};},[en]);
 return <main ref={root} className={styles.site} data-public-theme={theme} lang={en?'en':'ar'} dir={en?'ltr':'rtl'}><PublicFx/><PublicMeasurement/>
  <header className={styles.header}>
   <Link href={en?'/en/about':'/'} className={styles.brand}><Image src="/icons/brand-main.svg?v=20261029-gymeg-r2" width={42} height={42} alt={en?"GymEG logo":"شعار GymEG"}/><span>GymEG<small>{t('نظام إدارة الجيم','GYM MANAGEMENT')}</small></span></Link>
   <nav aria-label={t('القائمة الرئيسية','Main navigation')}><Link href={en?'/en/features':'/features'} aria-current="page">{t('المميزات','Features')}</Link><Link href={en?'/en/pricing':'/pricing'}>{t('الباقات','Pricing')}</Link><a href={en?'/en/downloads':'/#downloads'}>{t('التحميل','Downloads')}</a><a href={en?'/en/about#activation':'/#activation'}>{t('الشراء والدعم','Purchase & support')}</a><Link href={en?'/sign-in?lang=en':'/sign-in'}>{t('تسجيل الدخول','Sign in')}</Link><Link href={en?'/clubs?lang=en':'/clubs'}>{t('أنديتي','My clubs')}</Link></nav>
   <PublicMobileNav label={t('القائمة','Menu')} items={[{href: en?'/en/features':'/features', label: t('المميزات','Features'), current: true}, {href: en?'/en/pricing':'/pricing', label: t('الباقات','Pricing')}, {href: en?'/en/downloads':'/#downloads', label: t('التحميل','Downloads')}, {href: en?'/en/about#activation':'/#activation', label: t('الشراء والدعم','Purchase & support')}, {href: en?'/sign-in?lang=en':'/sign-in', label: t('تسجيل الدخول','Sign in')}, {href: en?'/clubs?lang=en':'/clubs', label: t('أنديتي','My clubs')}]}/>
   <div className={styles.headerTools}><button type="button" className={styles.assistantTool} data-testid="assistant-tool" onClick={()=>openAssistant()} aria-label={t('اسأل مساعد GymEG','Ask the GymEG assistant')}>✦</button>
    <button type="button" onClick={()=>setTheme(theme==='dark'?'light':'dark')} aria-label={theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
    <Link href={en?'/features':'/en/features'} hrefLang={en?'ar':'en'}>{en?'عربي':'EN'}</Link>
   </div>
  </header>

  <section className={own.hero} data-trial-hero>
   <span className={styles.label}><span/>{t('كل مميزات GymEG بالتفصيل','Every GymEG feature in detail')}</span>
   <h1>{t('كل ما يفعله GymEG بالتفصيل الذي تحتاجه قبل الشراء.','Everything GymEG does, in the detail you need before you buy.')}</h1>
   <div className={own.heroActions}>
    <Link className={styles.primary} href={trialHref}>{t('ابدأ التجربة المجانية','Start the free trial')}<ArrowUpRight size={20}/></Link>
    <Link className={styles.secondary} href={en?'/en/downloads':'/#downloads'}>{t('تحميل التطبيقات','Download the apps')}</Link><button type="button" className={styles.askAssistant} data-testid="ask-assistant" onClick={()=>openAssistant()}>{t('اسأل مساعد GymEG','Ask the GymEG assistant')}</button>
   </div>
   {/* On a phone the page opened on four text blocks and the first product image sat past the
       fold, so a visitor read what the system does before seeing it. The screenshot goes right
       under the hero actions there, and stays out of the way above 850px where the page has
       room to spread out. */}
   <Image className={own.heroShot} src={en?'/images/app-overview-demo-en.webp':'/images/app-overview-demo-ar.webp'} alt={t('شاشة النظام','The system screen')} width={720} height={376} priority sizes="(max-width:850px) 92vw, 1px"/>
   <p className={own.heroLead}>{t('هذه الصفحة ليست قائمة مزايا مختصرة: كل ما هو مكتوب هنا موجود في النظام الفعلي، ومجموعة حسب من يستخدمه — صاحب النادي، الفريق، والعضو — مع ما يحتاج إعدادًا عندك مذكورًا بصراحة.','This is not a short feature list: everything written here exists in the real system, grouped by who uses it — the owner, the staff and the member — and what needs setting up on your side is stated plainly.')}</p>
   <div className={own.stats}>
    <div className={own.stat}><b>{t('26 قسمًا','26 sections')}</b><span>{t('داخل مساحة النادي','inside the club workspace')}</span></div>
    <div className={own.stat}><b>{t('3 تطبيقات','3 apps')}</b><span>{t('أندرويد وويندوز وويب','Android, Windows and web')}</span></div>
    <div className={own.stat}><b>{t('عربي / English','Arabic / English')}</b><span>{t('لكل واجهة','every screen')}</span></div>
   </div>
  </section>

  <div className={own.toc}><div className={own.tocInner}>
   {groups.map(g=><a key={g.id} href={'#'+g.id}>{en?g.tagEn:g.tagAr}</a>)}
   <a href="#limits">{t('ما يحتاج إعدادًا','What needs setup')}</a>
  </div></div>

  {groups.map(g=><section key={g.id} id={g.id} className={own.group}>
   <div className={own.groupHead}>
    <span className={own.tag}>{en?g.tagEn:g.tagAr}</span>
    <h2>{en?g.titleEn:g.titleAr}</h2>
    <p>{en?g.leadEn:g.leadAr}</p>
   </div>
   <div className={own.cards}>
    {g.items.map(item=><article key={item.en} className={own.card}>
     <span className={own.icon}><item.icon size={22}/></span>
     <h3>{en?item.en:item.ar}</h3>
     <p>{en?item.bodyEn:item.bodyAr}</p>
     <ul className={own.bullets}>{(en?item.enPoints:item.arPoints).map(point=><li key={point}><Check size={14}/><span>{point}</span></li>)}</ul>
    </article>)}
   </div>
   {g.tryIt==='button'
    ? <p className={own.tryLine} data-trial-line="button"><span>{t('جرّب القسم ده على ناديك','Try this part on your own club')}</span><Link className={own.tryLineButton} href={trialHref}>{t('ابدأ التجربة','Start the trial')}<ArrowUpRight size={16}/></Link></p>
    : <p className={own.tryLine} data-trial-line="link"><Link className={own.tryLineLink} href={trialHref}>{t('جرّب القسم ده على ناديك','Try this part on your own club')}<ArrowUpRight size={16}/></Link></p>}
  </section>)}

  <section className={own.shots}>
   <div className={own.groupHead}>
    <span className={own.tag}>{t('من داخل النظام','From inside the system')}</span>
    <h2>{t('شوفه قبل ما تجربه','See it before you try it')}</h2>
    <p>{t('لقطات من النظام الفعلي ببيانات توضيحية، وليست بيانات عملاء.','Screens from the real system with demonstration data, never customer data.')}</p>
   </div>
   <div className={own.shotGrid}>
    {shots.map(shot=><figure key={shot.src} className={own.shot}><Image src={en&&shot.srcEn?shot.srcEn:shot.src} width={shot.w} height={shot.h} sizes="(max-width:1100px) 50vw, 420px" alt={en?shot.en:shot.ar}/><figcaption>{en?shot.en:shot.ar}</figcaption></figure>)}
   </div>
   <div className={own.phones}>
    {phones.map(shot=><figure key={shot.src} className={own.phone}><Image src={shot.src} width={390} height={844} sizes="(max-width:640px) 45vw, 240px" alt={en?shot.en:shot.ar}/><span>{en?shot.en:shot.ar}</span></figure>)}
   </div>
  </section>

  <section id="limits" className={own.honest}>
   <div className={own.groupHead}>
    <span className={own.tag}>{t('بصراحة','Plainly')}</span>
    <h2>{t('ما يعمل من أول يوم، وما يحتاج إعدادًا عندك','What works from day one, and what needs setting up on your side')}</h2>
    <p>{t('لا نبيعك شيئًا لن يعمل. القائمة الثانية ليست عيوبًا، لكنها تحتاج جهازًا أو حسابًا أو موافقة قبل التشغيل.','We do not sell you something that will not work. The second list is not a defect, but each item needs a device, an account or a consent before it runs.')}</p>
   </div>
   <div className={own.honestGrid}>
    <div className={`${own.honestCard} ${own.ready}`}>
     <h3><ShieldCheck size={19}/>{t('يعمل مباشرة بعد إنشاء النادي','Works right after the club is created')}</h3>
     <ul>{[t('تسجيل الأعضاء والاشتراكات والتجديد والتجميد','Registering members, memberships, renewals and freezes'),t('الحضور والكارت وQR والباركود','Attendance, the pass, QR and barcode'),t('التحصيل والخزنة والمستحقات','Collections, the cash desk and balances'),t('التقارير والتصدير','Reports and export'),t('الفروع والصلاحيات وسجل النشاط','Branches, permissions and the activity log'),t('النسخ الاحتياطي والاستيراد','Backup and import')].map(x=><li key={x}><Check size={14}/><span>{x}</span></li>)}</ul>
    </div>
    <div className={`${own.honestCard} ${own.setup}`}>
     <h3><Settings size={19}/>{t('يحتاج إعدادًا أو جهازًا عندك','Needs setup or a device on your side')}</h3>
     <ul>{[t('واتساب تلقائي: ربط رقم النادي وتشغيل خادم الرسائل','Automated WhatsApp: link the club number and run the messaging server'),t('إشعارات الموبايل: السماح بالإشعارات على كل جهاز','Mobile notifications: allow notifications on each device'),t('التعرف على الوجه: اختياري، بكاميرا وإضاءة وموافقة العضو','Face check-in: optional, needs a camera, lighting and member consent'),t('قارئ الكارت: يحتاج جهاز قارئ متوافقًا','Card reader: needs a compatible reader'),t('الدفع الإلكتروني: تفعيل حساب المزوّد','Online payment: activate the provider account'),t('الدخول والمزامنة تحتاج إنترنت، وتطبيق ويندوز يحتاج WebView2','Sign-in and sync need internet; the Windows app needs WebView2')].map(x=><li key={x}><Settings size={14}/><span>{x}</span></li>)}</ul>
    </div>
   </div>
  </section>

  <section className={own.cta}>
   <div>
    <span style={{fontSize:11,fontWeight:900,letterSpacing:'.06em',color:'#9de0ca'}}>{t('الخطوة التالية','Next step')}</span>
    <h2>{t('جرّب كل هذا على ناديك لمدة 30 يومًا','Try all of this on your own club for 30 days')}</h2>
    <p>{t('أنشئ حساب المالك، أكّد بريدك، وسمِّ ناديك. التطبيقات اختيارية ويمكنك العمل من المتصفح.','Create the owner account, confirm your email and name your club. The apps are optional; you can work from the browser.')}</p>
    <small>{t('لقطات الشاشة ببيانات توضيحية. الباقات والأسعار في صفحة الباقات.','Screenshots use demonstration data. Plans and prices are on the Pricing page.')}</small>
   </div>
   <div className={own.ctaActions}>
    <Link className={styles.primary} href={trialHref}>{t('ابدأ التجربة المجانية','Start the free trial')}<ArrowUpRight size={20}/></Link>
    <Link className={styles.secondary} href={en?'/en/downloads':'/#downloads'}>{t('تحميل التطبيقات','Download the apps')}</Link>
   </div>
  </section>

  <footer className={styles.footer}><SiteBadge/>
   <Link className={styles.brand} href={en?'/en/about':'/'}><Image src="/icons/brand-main.svg?v=20261029-gymeg-r2" width={36} height={36} alt={en?"GymEG logo":"شعار GymEG"}/>GymEG</Link>
   <p>{t('برنامج إدارة الجيم والنوادي الرياضية','Gym and fitness club management software')}</p>
   <div>
    <Link href={en?'/en/about':'/'}>{t('الرئيسية','Home')}</Link>
    <Link href="/member">{t('دخول العضو','Member sign-in')}</Link>
    <Link href={'/terms'+(en?'?lang=en':'')}>{t('شروط الخدمة','Terms of Service')}</Link>
    <Link href={'/privacy'+(en?'?lang=en':'')}>{t('سياسة الخصوصية','Privacy Policy')}</Link>
    <span>© {new Date().getUTCFullYear()} GymEG{t(' · جميع الحقوق محفوظة','. All rights reserved.')}</span>
   </div>
  </footer>
  <FeaturesTrialBar en={en}/>
  <PublicAssistantEmbed en={en}/>
 </main>;
}
