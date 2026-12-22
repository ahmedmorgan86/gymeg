"use client";
import Image from 'next/image';
import Link from 'next/link';
import {useRef,useState} from 'react';
import type {LucideIcon} from 'lucide-react';
import {ArrowUpRight,CalendarDays,ChartNoAxesCombined,Dumbbell,Expand,Languages,LayoutDashboard,ShoppingBag,ShieldCheck,Smartphone,UserCheck,UserRound,Users,Wallet,X} from 'lucide-react';
import styles from './product-gallery.module.css';
type GalleryScreen={id:string;src:string;srcEn?:string;srcAr?:string;w:number;h:number;ar:string;en:string;headline:string;english:string;description:string;detail:string;icon:LucideIcon;phone?:{src:string;w:number;h:number;ar:string;en:string}};
type MemberShot={id:string;src:string;ar:string;en:string};
const memberShots:MemberShot[]=[
 {id:'home',src:'/images/member-app-home.webp',ar:'الرئيسية والاشتراك',en:'Home and membership'},
 {id:'pass',src:'/images/member-app-pass.webp',ar:'كارت الدخول QR',en:'Entry pass QR'},
 {id:'subscription',src:'/images/member-app-subscription.webp',ar:'تفاصيل الاشتراك',en:'Membership details'},
 {id:'attendance',src:'/images/member-app-attendance.webp',ar:'سجل الحضور',en:'Attendance history'}
];
const screens:GalleryScreen[]=[
 {id:'attendance',src:'/images/app-attendance-ar.webp',srcEn:'/images/app-attendance-en.webp',srcAr:'/images/app-attendance-ar.webp',w:1512,h:579,ar:'الحضور',en:'Attendance',headline:'تسجيل الحضور يومًا بيوم',english:'Attendance recorded day by day',description:'تسجيل حضور بالكارت أو بالاسم، وسجل زيارات يوضح من حضر ومن لم يحضر.',detail:'Check members in by card or by name, with a visit log that shows who came and who did not.',icon:UserCheck},
 {id:'members',src:'/images/app-members.webp',w:1280,h:720,ar:'الأعضاء والاشتراكات',en:'Members & memberships',headline:'ملف كل عضو واشتراكه',english:'Every member record and membership',description:'بحث سريع، حالة الاشتراك، تاريخ الانتهاء، والحضور من نفس الجدول.',detail:'Quick search, membership status, expiry and attendance in one table.',icon:Users},
 {id:'classes',src:'/images/app-classes.webp',w:1280,h:720,ar:'الحصص والحجوزات',en:'Classes & bookings',headline:'جدول الحصص والحجوزات',english:'Class schedule and bookings',description:'حصص أسبوعية بسعة وحضور، وحجوزات الأعضاء في جدول واحد.',detail:'Weekly classes with capacity and attendance, plus member bookings in one schedule.',icon:CalendarDays},
 {id:'shop',src:'/images/app-shop-private.webp?v=20261029-gymeg-r2',w:1440,h:1000,ar:'المتجر والمخزون',en:'Sales & inventory',headline:'المبيعات وإدارة المخزون',english:'Sales and stock management',description:'منتجات بصورها، مخزون واضح، وبيع في خطوات مباشرة.',detail:'Product images, clear stock and a direct sales flow.',icon:ShoppingBag},
 {id:'training',src:'/images/app-training-private.webp?v=20261029-gymeg-r2',w:1440,h:1000,ar:'التدريب والمتابعة',en:'Training & progress',headline:'إنشاء برامج التدريب ومتابعتها',english:'Create and track training programs',description:'حديد وكارديو وبرامج مرنة، مع متابعة تنفيذ تمارين الأعضاء.',detail:'Strength, cardio and flexible programs with member workout tracking.',icon:Dumbbell},
 {id:'reports',src:'/images/app-reports-private.webp?v=20261029-gymeg-r2',w:1440,h:1000,ar:'التقارير والتحصيل',en:'Reports & collections',headline:'تقارير التحصيل والفروع',english:'Collections and branch reports',description:'فترات وفروع وفواتير وتحصيل، في تقارير تجمع التفاصيل.',detail:'Periods, branches, invoices and collections brought together in detailed reports.',icon:ChartNoAxesCombined},
 {id:'finance',src:'/images/app-finance.webp',w:1280,h:720,ar:'التحصيل والمصروفات',en:'Collections & expenses',headline:'الخزنة والمصروفات',english:'Cash and expenses',description:'تحصيل نقدي وبطاقة وتحويل، ومصروفات مسجلة يومًا بيوم.',detail:'Cash, card and transfer collections with day-by-day recorded expenses.',icon:Wallet},
 {id:'english',src:'/images/app-english.webp',w:1280,h:720,ar:'الواجهة الإنجليزية',en:'English interface',headline:'عربي وإنجليزي بواجهة واحدة',english:'Arabic and English in one interface',description:'نفس البيانات والصلاحيات، وواجهة إنجليزية كاملة لفريقك.',detail:'The same data and permissions with a full English interface for your team.',icon:Languages},
 {id:'member',src:'/images/member-app-home.webp',w:390,h:844,ar:'تطبيق العضو',en:'Member app',headline:'تطبيق العضو: الاشتراك والكارت والحضور',english:'Member app: membership, pass and attendance',description:'العضو يفتح مساحته من الموبايل: حالته واشتراكه، كارت الدخول برمز QR، حضوره، وبرنامجه.',detail:'Members open their own space on mobile: membership status, an entry pass with QR, attendance and their training program.',icon:UserRound}
];
export default function ProductGallery({en}:{en:boolean}){
 const [active,setActive]=useState(0);const dialog=useRef<HTMLDialogElement>(null);const screen=screens[active],Icon=screen.icon;
 const t=(ar:string,english:string)=>en?english:ar;
 return <section className={styles.gallery} aria-labelledby="product-gallery-title">
  <div className={styles.intro}><span className={styles.eyebrow}>GymEG / PRODUCT SCREENS</span><h2 id="product-gallery-title">{t('شاهد النظام من الداخل','See the system in action')}</h2><p>{t('اختر شاشة من شاشات الإدارة أو تطبيق العضو، وافتح الصورة بحجم أكبر لمراجعة الواجهة.','Choose an admin screen or the member app, then enlarge a screenshot to inspect the interface.')}</p></div>
  <div className={styles.stage}>
   <div className={styles.orbit} aria-hidden="true"/>
   <div className={styles.toolbar} role="group" aria-label={t('اختر شاشة التطبيق','Choose an application screen')}>{screens.map((item,index)=>{const ItemIcon=item.icon;return <button type="button" key={item.id} aria-pressed={active===index} onClick={()=>setActive(index)}><ItemIcon size={18}/>{en?item.en:item.ar}</button>;})}</div>
   <div className={styles.stageHeading} aria-live="polite"><div><span>0{active+1} / GymEG</span><h3>{en?screen.english:screen.headline}</h3><p>{en?screen.detail:screen.description}</p></div><Icon size={40} strokeWidth={1.2} aria-hidden="true"/></div>
   {screen.id==='member'?<div className={styles.memberScreens}>{memberShots.map(shot=><figure key={shot.id}><div className={styles.phone}><div className={styles.phoneNotch} aria-hidden="true"/><Image src={shot.src} width={390} height={844} sizes="(max-width:650px) 30vw, 210px" alt={(en?shot.en:shot.ar)+t(' في تطبيق العضو، ببيانات نادٍ تجريبي',' in the member app, with demonstration club data')}/></div><figcaption className={styles.mobileTag}><Smartphone size={16}/>{en?shot.en:shot.ar}</figcaption></figure>)}</div>:(<div className={styles.screenLayout}>
    <figure className={styles.browser} key={screen.id}><div className={styles.browserChrome}><span aria-hidden="true"><i/><i/><i/></span><b>GymEG / {en?screen.en:screen.ar}</b><button type="button" onClick={()=>dialog.current?.showModal()} aria-label={t('تكبير لقطة الواجهة','Enlarge interface screenshot')}><Expand size={16}/></button></div><Image src={en?(screen.srcEn??screen.src):(screen.srcAr??screen.src)} width={screen.w} height={screen.h} sizes="(max-width:850px) 100vw, 1000px" alt={t('لقطة من النظام: ','Screenshot: ')+(en?screen.en:screen.ar)+t('، ببيانات نادٍ تجريبي',' — demonstration club data')}/></figure>
    <aside className={styles.phoneColumn}><div className={styles.phone}><div className={styles.phoneNotch} aria-hidden="true"/><Image src={screen.phone?.src ?? '/images/app-member-private.webp?v=20261029-gymeg-r2'} width={screen.phone?.w ?? 390} height={screen.phone?.h ?? 844} sizes="240px" alt={screen.phone?(en?screen.phone.en:screen.phone.ar)+t('، ببيانات نادٍ تجريبي',' — demonstration club data'):t('واجهة تطبيق العضو بمعلومات شخصية مخفية','Member application interface with personal details obscured')}/></div><span className={styles.mobileTag}><Smartphone size={16}/>{screen.phone?(en?screen.phone.en:screen.phone.ar):t('تطبيق العضو: الاشتراك والكارت والتدريب','Member app: membership, pass and training')}</span></aside>
   </div>)}
   <p className={styles.privacy}><ShieldCheck size={15}/>{t('لقطات حقيقية من النظام ببيانات توضيحية، مش سجلات نادي حقيقي.','Real captures from the system with demonstration data, not a real club\'s records.')}</p>
  </div>
  <div className={styles.bottom}><div><span>{t('جرّب النظام ببيانات ناديك','TRY IT WITH YOUR OWN CLUB')}</span><h3>{t('جرّب إضافة عضو وتجديد اشتراك وتسجيل حضور.','Try registering a member, renewing and checking in.')}</h3></div><Link href="/demo">{t('ابدأ تجربتك 14 يومًا','Start your 14-day trial')}<ArrowUpRight size={22}/></Link></div>
  <dialog ref={dialog} className={styles.lightbox} aria-label={t('لقطة مكبرة من واجهة التطبيق','Enlarged application interface screenshot')} onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close();}}><button type="button" className={styles.close} onClick={()=>dialog.current?.close()} aria-label={t('إغلاق الصورة','Close screenshot')}><X size={24}/></button><Image src={screen.src} width={screen.w} height={screen.h} sizes="95vw" alt={en?screen.en:screen.ar}/></dialog>
 </section>;
}
