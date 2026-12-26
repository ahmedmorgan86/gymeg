"use client";
import PublicFx from '../public-fx';
import PublicThemeSync from '../public-theme-sync';
import PublicMeasurement from '../public-measurement';
import {usePublicTheme} from '../use-public-theme';
import PublicHeader from '../public-header';
import Image from 'next/image';
import ContactBand from '../contact-band';
import Link from 'next/link';
import {keepUnits} from '../lib/number-text';
import {limitCount} from '../lib/plan-labels';
import {quoteSubscription} from '../lib/plan-quote';
import {useState} from 'react';
import {ArrowLeft,ArrowRight,Building2,Check,Cloud,Headphones,Languages,Lock,Users,UserCog,X,Zap} from 'lucide-react';
import type {PlanFeature,PublicPlan} from '../lib/public-plans';
import {siteOrigin} from '../lib/seo';
import styles from './pricing.module.css';
import SiteBadge from '../site-badge';
import {PublicFooter} from '../public-chrome';
import PublicAssistantEmbed from '../public-assistant-embed';

// The assistant widget hides its floating button on a phone; these two entries are how the panel
// opens there. Same contract as the landing page.
function openAssistant(){const w=window as unknown as {gymegAssistantOpen?:()=>void};if(typeof w.gymegAssistantOpen==='function')w.gymegAssistantOpen();}


// Five rows every card shows, then the four Pro differences. `subscriptions` and `prioritySupport`
// are not plan flags: subscriptions are the product itself on every plan, and priority support is a
// service promise the platform owner keeps rather than a switch in the code (main, 25 December 2026).
type RowKey=PlanFeature|'subscriptions'|'prioritySupport';
const featureOrder:RowKey[]=['subscriptions','sms','pulse','whatsappAutomation','gates'];
const proOrder:RowKey[]=['allBranchReports','activityExport','customPermissions','prioritySupport'];
// A Pro row is on for Pro only; the five core rows read the plan's own feature block.
const rowOn=(plan:PublicPlan,key:RowKey)=>key==='subscriptions'?true:key==='prioritySupport'?plan.id==='pro':key in plan.features?plan.features[key as PlanFeature]:false;
const featureLabel:Record<RowKey,{ar:string;en:string;bodyAr:string;bodyEn:string}>={
 sms:{ar:'رسائل SMS',en:'SMS messages',bodyAr:'رسالة قصيرة من النظام لرقم العضو عند الحضور والتجديد والمتابعة.',bodyEn:'Short messages from the system to the member number for attendance, renewal and follow-up.'},
 pulse:{ar:'متابعة الأعضاء — Pulse',en:'Member follow-up — Pulse',bodyAr:'قائمة تلقائية بمن ينتهي قريبًا ومن غاب ومن تأخر في السداد، باعتماد منك قبل أي رسالة.',bodyEn:'An automatic queue of who is ending soon, who went quiet and who is behind, approved by you before any message.'},
 whatsappAutomation:{ar:'واتساب تلقائي',en:'Automated WhatsApp',bodyAr:'رسائل واتساب بقواعد من رقم النادي لمن وافق على الاستلام.',bodyEn:'Rule-based WhatsApp messages from the club number to members who opted in.'},
 gates:{ar:'البوابات',en:'Turnstiles and gates',bodyAr:'ربط بوابات الدخول بالنظام لتفتح ببطاقة العضو وتُسجّل الحضور.',bodyEn:'Connect entry gates so they open with the member pass and record attendance.'},
 subscriptions:{ar:'إدارة الاشتراكات + QR',en:'Memberships + QR',bodyAr:'اشتراكات وفترات وتجديد وحضور بكارت أو QR، في كل باقة.',bodyEn:'Memberships, terms, renewal and check-in by card or QR, on every plan.'},
 allBranchReports:{ar:'تقارير مجمّعة للفروع',en:'Consolidated branch reports',bodyAr:'تقرير واحد بكل الفروع، صف لكل فرع وإجمالي، يتحمّل Excel.',bodyEn:'One report across every branch, a row per branch plus a total, exported to Excel.'},
 activityExport:{ar:'تصدير سجل النشاط',en:'Activity-log export',bodyAr:'تنزيل سجل النشاط للفترة اللي تختارها كملف CSV.',bodyEn:'Download the activity log for the period you choose as a CSV.'},
 customPermissions:{ar:'صلاحيات مخصصة',en:'Custom permissions',bodyAr:'صلاحيات لكل موظف على حدة: أي فرع، وأي شاشة، وأي عملية.',bodyEn:'Per-staff permissions: which branch, which screen and which action.'},
 prioritySupport:{ar:'أولوية دعم فني وتهيئة',en:'Priority support and onboarding',bodyAr:'أولوية في الرد وتهيئة أولية مع فريق المنصة.',bodyEn:'Priority replies and an onboarding session with the platform team.'},
};
const money=(minor:number)=>Math.round(minor/100).toLocaleString('en-US');
const featured='standard';

export default function PricingSite({en,plans}:{en:boolean;plans:PublicPlan[]}){
 const [theme]=usePublicTheme();
 const [cycle,setCycle]=useState<'monthly'|'yearly'>('monthly');
 const t=(ar:string,english:string)=>en?english:ar;
 // One worked example, computed from the published plan rather than written by hand,
 // so the extra-branch price on the page is arithmetic a visitor can check.
 const examplePlan=plans.find(plan=>plan.id===featured)??plans[0];
 const examplePrice=examplePlan?{monthlyMinor:examplePlan.monthlyMinor,annualMinor:examplePlan.annualMinor,extraBranchMinor:examplePlan.extraBranchMinor,includedBranches:examplePlan.limits.branches}:null;
 const exampleMonthly=examplePlan&&examplePrice?quoteSubscription(examplePrice,'monthly',examplePlan.limits.branches+1):null;
 const exampleYearly=examplePlan&&examplePrice?quoteSubscription(examplePrice,'annual',examplePlan.limits.branches+1):null;
 const trialHref=en?'/sign-in?register=1&lang=en':'/sign-in?register=1';
 const termLink='/terms'+(en?'?lang=en':'');
 return <main className={`${styles.page} theme-${theme}`} dir={en?'ltr':'rtl'} lang={en?'en':'ar'}><PublicThemeSync/><PublicFx/><PublicMeasurement/>
 <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({'@context':'https://schema.org','@type':'SoftwareApplication',name:'GymEG',applicationCategory:'BusinessApplication',operatingSystem:'Web, Windows, Android',url:siteOrigin()+(en?'/en/pricing':'/pricing'),inLanguage:en?'en':'ar',offers:plans.map(plan=>({'@type':'Offer',name:plan.name,price:(plan.monthlyMinor/100).toFixed(2),priceCurrency:plan.currency,priceSpecification:{'@type':'UnitPriceSpecification',price:(plan.monthlyMinor/100).toFixed(2),priceCurrency:plan.currency,unitCode:'MON'},url:siteOrigin()+(en?'/en/pricing':'/pricing'),addOn:{'@type':'Offer',name:en?'Extra branch':'فرع إضافي',price:(plan.extraBranchMinor/100).toFixed(2),priceCurrency:plan.currency,priceSpecification:{'@type':'UnitPriceSpecification',price:(plan.extraBranchMinor/100).toFixed(2),priceCurrency:plan.currency,unitCode:'MON'}}}))}).replaceAll('<','\\u003c')}}/>
  <PublicHeader en={en}/>

  <section className={styles.hero}>
   <h1>{t('السعر والحدود مكتوبين قبل ما تدفع','You see the price and the limits before you pay')}</h1>
   <p className={styles.lead}>{t('٣ باقات تناسب حجم ناديك، تشمل الفروع والأعضاء والموظفين. اختر خطتك الشهرية أو السنوية.','Three plans for the size of your club, covering branches, members and staff. Choose monthly or yearly.')}</p>
   
   {/* Two choices only: the discount is a note beside the control, not a third option. */}
   <p className={styles.trialStrip}><Zap size={16} aria-hidden="true"/>{t('14 يوم تجربة مجانية · بدون بطاقة الدفع · إلغاء في أي وقت','14 days free · no card · cancel anytime')}</p>
   <div className={styles.toggle} role="group" aria-label={t('طريقة الدفع','Billing period')}>
    <button type="button" aria-pressed={cycle==='monthly'} data-measure="billing_cycle" data-measure-cycle="monthly" onClick={()=>setCycle('monthly')}>{t('الدفع شهري','Pay monthly')}</button>
    <button type="button" aria-pressed={cycle==='yearly'} data-measure="billing_cycle" data-measure-cycle="yearly" onClick={()=>setCycle('yearly')}>{t('الدفع سنوي (توفير شهرين)','Pay yearly (two months free)')}</button>
   </div>
  </section>

  <section className={styles.plans} aria-label={t('الباقات المتاحة','Available plans')}>
   {/* One company route under the cards, for the club that wants to ask before it picks. */}
   <ContactBand ar="صفحة التواصل" en="Contact page" english={en} question={t('عايز تعرف الباقة المناسبة لناديك؟','Want to know which plan fits your club?')} />
   {plans.map(plan=>{const yearly=cycle==='yearly';const perMonth=Math.round(plan.annualMinor/12/100).toLocaleString('en-US');return <article key={plan.id} className={styles.card} data-plan={plan.id} data-featured={plan.id===featured}>
    <div className={styles.cardHead}><h2>{en?plan.name:plan.nameAr}</h2><span className={styles.planPill}>{plan.id==='basic'?t('لنادٍ واحد','For one club'):plan.id==='standard'?t('الأكثر اختيارًا','Most chosen'):t('لسلاسل النوادي','For club chains')}</span></div>
    <p className={styles.price}><strong>{yearly?money(plan.annualMinor):money(plan.monthlyMinor)}</strong><span>{yearly?t('ج.م / سنويًا','EGP / year'):t('ج.م / شهريًا','EGP / month')}</span></p>
    <p className={styles.annual}>{keepUnits(yearly?t(`${perMonth} ج.م شهريًا عند الدفع السنوي`,`${perMonth} EGP per month when paid yearly`):t(`أو ${money(plan.annualMinor)} ج.م سنويًا (وفّر شهرين)`,`or ${money(plan.annualMinor)} EGP a year (two months free)`))}</p>
    <Link prefetch={false} className={styles.cardAction} data-measure-plan={plan.id} href={trialHref}>{t('ابدأ 14 يوم تجربة','Start a 14-day trial')}</Link>
    {/* The yearly total and the saving are printed once, under the monthly price. The second copy
        under the button said the same two numbers again (Ahmed, 25 December 2026). */}
    {plan.extraBranchMinor>0&&<p className={styles.extraBranch}>{t(`إضافة فرع: ${money(plan.extraBranchMinor)} ج.م شهريًا (حتى ${limitCount(plan.limits.maxBranches)} فروع)`,`Extra branch: ${money(plan.extraBranchMinor)} EGP a month (up to ${limitCount(plan.limits.maxBranches)} branches)`)}</p>}
    <ul className={styles.limits}>
     <li><Building2 size={16}/>{t('الفروع','Branches')}<b>{limitCount(plan.limits.branches)}</b></li>
     <li><Users size={16}/>{t('الأعضاء','Members')}<b>{limitCount(plan.limits.members)}</b></li>
     <li><UserCog size={16}/>{t('الموظفون','Staff')}<b>{limitCount(plan.limits.staff)}</b></li>
    </ul>
    <ul className={styles.features}>
     {[...featureOrder,...(plan.id==='pro'?proOrder:[])].map(key=>{const on=rowOn(plan,key);return <li key={key} data-on={on}>{on?<Check size={16}/>:<X size={16}/>}{t(featureLabel[key].ar,featureLabel[key].en)}</li>;})}
    </ul>
   </article>;})}
  </section>

  {examplePlan&&exampleMonthly&&exampleYearly&&<p className={styles.extraNote}>{keepUnits(t(`مثال محسوب: ${en?examplePlan.name:examplePlan.nameAr} + فرع إضافي = ${money(examplePlan.monthlyMinor)} + ${money(examplePlan.extraBranchMinor)} = ${money(exampleMonthly.totalMinor)} ج.م شهريًا، أو ${money(exampleYearly.totalMinor)} ج.م سنويًا.`,`Worked example: ${examplePlan.name} + one extra branch = ${money(examplePlan.monthlyMinor)} + ${money(examplePlan.extraBranchMinor)} = ${money(exampleMonthly.totalMinor)} EGP a month, or ${money(exampleYearly.totalMinor)} EGP a year.`))}</p>}

  {/* The one gift the product can actually deliver: the legacy import is a built feature
      (legacy.import, the «نقل البيانات القديمة» tab), not a promise of human setup. Installation and
      staff training are not services GymEG performs, so they are never called gifts here. */}
  <p className={styles.gift}>{t('تحويل بيانات ناديك القديمة علينا — مجانًا مع أي باقة','Moving your old club data is on us - free with any plan')}</p>
  {/* The chain band: a club past ten branches asks for a quote instead of reading a card that does not fit it. */}
  <section className={styles.chainBand} aria-label={t('أكتر من 10 فروع','More than 10 branches')}>
   <h2>{t('عندك أكتر من 10 فروع؟','More than 10 branches?')}</h2>
   <p>{t('فروع وأعضاء غير محدودين، ربط API مخصص، ومدير حساب.','Unlimited branches and members, a custom API connection, and an account manager.')}</p>
   <Link prefetch={false} className={styles.cardAction} href={en?'/en/contact':'/contact'}>{t('تواصل معنا لعرض سعر مخصص','Contact us for a custom quote')}</Link>
  </section>
  {/* Ahmed's payment note: the manual transfer path that exists today, and the message quota. */}
  <p className={styles.extraNote}>{t('الدفع متاح عبر InstaPay والمحافظ الإلكترونية. باقات رسائل SMS والواتساب تُحتسب حسب الحصة المحددة لكل باقة.','Payment is available by InstaPay and e-wallet. SMS and WhatsApp bundles are counted against the quota set for each plan.')}</p>
  <section className={styles.trust} aria-label={t('ضمانات','Assurances')}>
   <div><Lock size={16}/><b>{t('بياناتك ملكك','Your data is yours')}</b><span>{t('نسخة احتياطية مشفّرة يوميًا من GymEG، وتصدير كامل لبياناتك في أي وقت.','A daily encrypted backup by GymEG, and a full export of your data at any time.')}</span></div>
   <div><Languages size={16}/><b>{t('عربي وإنجليزي','Arabic and English')}</b><span>{t('الواجهة والتقارير والفواتير بلغتين، من اليمين لليسار ومن اليسار لليمين.','The interface, reports and invoices in both languages, right-to-left and left-to-right.')}</span></div>
   <div><Cloud size={16}/><b>{t('ويب وويندوز وأندرويد','Web, Windows and Android')}</b><span>{t('نفس الحساب ونفس الصلاحيات على كل جهاز.','The same account and the same permissions on every device.')}</span></div>
   <div><Headphones size={16}/><b>{t('دعم بالعربي','Support in Arabic')}</b><span>{t('طلبات من حساب النادي وتطبيق دعم مستقل.','Requests from the club account and a dedicated support app.')}</span></div>
  </section>

  <section className={styles.matrix}>
   <h2>{t('إيه اللي في كل باقة','What each plan includes')}</h2>
   <table>
    <thead><tr><th scope="col">{t('الميزة','Feature')}</th>{plans.map(plan=><th key={plan.id} scope="col">{en?plan.name:plan.nameAr}</th>)}</tr></thead>
    <tbody>
     {featureOrder.map(key=><tr key={key}><th scope="row"><span>{t(featureLabel[key].ar,featureLabel[key].en)}</span><small>{t(featureLabel[key].bodyAr,featureLabel[key].bodyEn)}</small></th>{plans.map(plan=><td key={plan.id} data-plan={plan.name}>{rowOn(plan,key)?<Check size={17} aria-label={t('موجودة','Included')}/>:<X size={17} aria-label={t('غير موجودة','Not included')}/>}</td>)}</tr>)}
     {proOrder.map(key=><tr key={key}><th scope="row"><span>{t(featureLabel[key].ar,featureLabel[key].en)}</span><small>{t(featureLabel[key].bodyAr,featureLabel[key].bodyEn)}</small></th>{plans.map(plan=><td key={plan.id} data-plan={plan.name}>{rowOn(plan,key)?<Check size={17} aria-label={t('موجودة','Included')}/>:<X size={17} aria-label={t('غير موجودة','Not included')}/>}</td>)}</tr>)}
     <tr><th scope="row"><span>{t('إضافة فرع','Extra branch')}</span><small>{t('لكل فرع فوق عدد فروع الباقة، شهريًا. السنوي عشرة شهور.','For each branch past the plan’s branch count, a month. The yearly price is ten months.')}</small></th>{plans.map(plan=><td key={plan.id} data-plan={plan.name}>{t(`${money(plan.extraBranchMinor)} ج.م`,`${money(plan.extraBranchMinor)} EGP`)}</td>)}</tr>
    </tbody>
   </table>
   <p className={styles.note}>{t('الأسعار بالجنيه المصري قبل أي ضريبة أو رسوم تحويل. الحدود قابلة للزيادة باتفاق، والترقية أو التنزيل بنفس الحساب وبنفس البيانات.','Prices are in Egyptian pounds before any tax or transfer fee. Limits can be raised by agreement, and you can move up or down on the same account and the same data.')}</p>
   <ContactBand ar="صفحة التواصل" en="Contact page" english={en} question={t('عندك بيانات قديمة وعايز تعرف بتتحوّل إزاي؟','Have old records and want to know how they move over?')} />
  </section>

  <section className={styles.cta}>
   <Zap size={22}/>
   <div><h2>{t('جرّب 14 يوم مجانًا','Try 14 days free')}</h2><p>{t('من غير كارت ومن غير دفع. ابدأ بنادي واحد، ولو عايز باقة أكبر بنقل بياناتك معاك.','No card and no payment. Start with one club, and if you move to a bigger plan your data comes with you.')}</p></div>
   <Link prefetch={false} className={styles.primary} href={trialHref}>{t('ابدأ الآن','Start now')}{en?<ArrowRight size={17}/>:<ArrowLeft size={17}/>}</Link>
  </section>

  <section className={styles.faq}>
   <h2>{t('أسئلة قبل ما تبدأ','Before you start')}</h2>
   <div><h3>{t('إمتى أدفع؟','When do I pay?')}</h3><p>{t('التجربة 14 يوم من غير دفع. بعد كده التفعيل باتفاق مكتوب مع الدعم، ومفيش خصم تلقائي من غير موافقتك.','The trial is 14 days with no payment. After that, activation is by written agreement with support, and nothing is charged automatically without your approval.')}</p></div>
   <div><h3>{t('أقدر ألغي؟','Can I cancel?')}</h3><p>{t('أيوه، في أي وقت من حساب النادي. الإلغاء بيوقف التجديد، وبيفضل حسابك شغال لحد آخر فترة مدفوعة.','Yes, at any time from the club account. Cancelling stops the renewal and the account keeps working to the end of the paid period.')}</p></div>
   <div><h3>{t('الاسترداد؟','Refunds?')}</h3><p>{t('الاسترداد بيتظبط على شروط الخدمة المكتوبة، وبنوضح المبلغ قبل التفعيل. تقدر تقرا ','Refunds follow the written terms of service, and the amount is shown before activation. You can read ')}<Link prefetch={false} href={termLink}>{t('شروط الخدمة','the terms of service')}</Link>{t(' قبل أي دفع.',' before paying anything.')}</p></div>
   <div><h3>{t('أقدر أغير الباقة؟','Can I change plan?')}</h3><p>{t('أيوه، ترقية أو تنزيل بنفس الحساب وبنفس البيانات، والحدود الجديدة بتطبق من يوم التغيير.','Yes, up or down on the same account and the same data, and the new limits apply from the day of the change.')}</p></div>
   <div><h3>{t('الأسعار شاملة الضريبة؟','Do the prices include tax?')}</h3><p>{t('لأ، الأسعار بالجنيه المصري قبل أي ضريبة أو رسوم تحويل، وأي مبلغ إضافي بيتوضح قبل التفعيل.','No. Prices are in Egyptian pounds before any tax or transfer fee, and any extra amount is shown before activation.')}</p></div>
  </section>

  <PublicFooter en={en}/>
  <PublicAssistantEmbed en={en}/>
 </main>;
}
