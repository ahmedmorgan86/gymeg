"use client";
import PublicFx from '../public-fx';
import PublicThemeSync from '../public-theme-sync';
import PublicMobileNav from '../public-mobile-nav';
import PublicMeasurement from '../public-measurement';
import {usePublicTheme} from '../use-public-theme';
import Image from 'next/image';
import {WHATSAPP_NUMBER} from '../whatsapp-contact';
import Link from 'next/link';
import {keepUnits} from '../lib/number-text';
import {limitCount} from '../lib/plan-labels';
import {quoteSubscription} from '../lib/plan-quote';
import {useState} from 'react';
import {ArrowLeft,ArrowRight,Building2,Check,Cloud,Headphones,Languages,Lock,Moon,Sun,Users,UserCog,X,Zap} from 'lucide-react';
import type {PlanFeature,PublicPlan} from '../lib/public-plans';
import {siteOrigin} from '../lib/seo';
import styles from './pricing.module.css';
import SiteBadge from '../site-badge';
import {PublicFooter} from '../public-chrome';
import PublicAssistantEmbed from '../public-assistant-embed';

// The assistant widget hides its floating button on a phone; these two entries are how the panel
// opens there. Same contract as the landing page.
function openAssistant(){const w=window as unknown as {gymegAssistantOpen?:()=>void};if(typeof w.gymegAssistantOpen==='function')w.gymegAssistantOpen();}


const featureOrder:PlanFeature[]=['sms','pulse','whatsappAutomation','gates'];
const featureLabel:Record<PlanFeature,{ar:string;en:string;bodyAr:string;bodyEn:string}>={
 sms:{ar:'رسائل SMS',en:'SMS messages',bodyAr:'رسالة قصيرة من النظام لرقم العضو عند الحضور والتجديد والمتابعة.',bodyEn:'Short messages from the system to the member number for attendance, renewal and follow-up.'},
 pulse:{ar:'متابعة الأعضاء — Pulse',en:'Member follow-up — Pulse',bodyAr:'قائمة تلقائية بمن ينتهي قريبًا ومن غاب ومن تأخر في السداد، باعتماد منك قبل أي رسالة.',bodyEn:'An automatic queue of who is ending soon, who went quiet and who is behind, approved by you before any message.'},
 whatsappAutomation:{ar:'واتساب تلقائي',en:'Automated WhatsApp',bodyAr:'رسائل واتساب بقواعد من رقم النادي لمن وافق على الاستلام.',bodyEn:'Rule-based WhatsApp messages from the club number to members who opted in.'},
 gates:{ar:'البوابات',en:'Turnstiles and gates',bodyAr:'ربط بوابات الدخول بالنظام لتفتح ببطاقة العضو وتُسجّل الحضور.',bodyEn:'Connect entry gates so they open with the member pass and record attendance.'},
};
const money=(minor:number)=>Math.round(minor/100).toLocaleString('en-US');
const featured='standard';

export default function PricingSite({en,plans}:{en:boolean;plans:PublicPlan[]}){
 const [theme,setTheme]=usePublicTheme();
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
  <header className={styles.header}>
   <Link href={en?'/en/about':'/'} className={styles.brand}><Image src="/icons/brand-main.svg?v=20261029-gymeg-r2" width={38} height={38} alt={en?"GymEG logo":"شعار GymEG"}/><span>GymEG<small>{t('نظام إدارة الجيم','GYM MANAGEMENT')}</small></span></Link>
   <nav aria-label={t('القائمة الرئيسية','Main navigation')}><Link href={en?'/en/features':'/features'}>{t('المميزات','Features')}</Link><Link href={en?'/en/pricing':'/pricing'} aria-current="page">{t('الباقات','Pricing')}</Link><a href={en?'/en/downloads':'/#downloads'}>{t('التحميل','Downloads')}</a><a href={en?'/en/about#activation':'/#activation'}>{t('الشراء والدعم','Purchase & support')}</a><Link href={en?'/sign-in?lang=en':'/sign-in'}>{t('تسجيل الدخول','Sign in')}</Link><Link href={en?'/clubs?lang=en':'/clubs'}>{t('أنديتي','My clubs')}</Link></nav>
   <div style={{display:'flex',alignItems:'center',gap:8}}><button type="button" className={styles.assistantTool} data-testid="assistant-tool" onClick={()=>openAssistant()} aria-label={t('اسأل مساعد GymEG','Ask the GymEG assistant')}>✦</button><button type="button" className={styles.lang} onClick={()=>setTheme(theme==='dark'?'light':'dark')} aria-label={t('الوضع النهاري','Light mode')} aria-pressed={theme==='light'} title={theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')} style={{display:'inline-flex',alignItems:'center',background:'none',cursor:'pointer'}}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}</button>   <Link className={styles.lang} href={en?'/pricing':'/en/pricing'} hrefLang={en?'ar':'en'}>{en?'عربي':'EN'}</Link></div>
   {/* Under 718px the header's inline nav is hidden (pricing.module.css) and this menu is the only
       way to the other public pages. Every other public page already renders it; the pricing page
       was the one that kept the hidden nav and no replacement, so a phone saw a header with a brand,
       two icon buttons and nothing to navigate with (2026-12-21). */}
   <PublicMobileNav label={t('القائمة','Menu')} items={[
    {href: en?'/en/features':'/features', label: t('المميزات','Features')},
    {href: en?'/en/pricing':'/pricing', label: t('الباقات','Pricing'), current: true},
    {href: en?'/en/downloads':'/#downloads', label: t('التحميل','Downloads')},
    {href: en?'/en/about#activation':'/#activation', label: t('الشراء والدعم','Purchase & support')},
    {href: en?'/sign-in?lang=en':'/sign-in', label: t('تسجيل الدخول','Sign in')},
    {href: en?'/clubs?lang=en':'/clubs', label: t('أنديتي','My clubs')},
   ]} />
  </header>

  <section className={styles.hero}>
   <h1>{t('باقة واحدة لكل نادٍ، والسعر واضح من الأول','One plan per club, with the price clear from the start')}</h1>
   <p className={styles.lead}>{t('تلات باقات بالجنيه المصري، ورسائل SMS في كل واحدة. الفرق في عدد الفروع والأعضاء والموظفين، وفي Pulse والواتساب التلقائي والبوابات. جرّب 14 يوم مجانًا قبل أي دفع.','Three plans in Egyptian pounds, with SMS in every one. The difference is the number of branches, members and staff, plus Pulse, automated WhatsApp and gates. Try 14 days free before paying anything.')}</p>
   <div className={styles.heroActions}>
    <Link className={styles.primary} href={trialHref}>{t('ابدأ تجربة 14 يوم مجانًا','Start a 14-day free trial')}{en?<ArrowRight size={17}/>:<ArrowLeft size={17}/>}</Link>
    <a className={styles.secondary} href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer">{t('الشراء والتفعيل','Purchase and activation')}</a><button type="button" className={styles.askAssistant} data-testid="ask-assistant" onClick={()=>openAssistant()}>{t('اسأل مساعد GymEG','Ask the GymEG assistant')}</button>
   </div>
   {/* Two choices only: the discount is a note beside the control, not a third option. */}
   <p className={styles.discountNote}>{t('خصم شهرين على السنوي','Two months off the yearly plan')}</p>
   <div className={styles.toggle} role="group" aria-label={t('طريقة الدفع','Billing period')}>
    <button type="button" aria-pressed={cycle==='monthly'} data-measure="billing_cycle" data-measure-cycle="monthly" onClick={()=>setCycle('monthly')}>{t('شهري','Monthly')}</button>
    <button type="button" aria-pressed={cycle==='yearly'} data-measure="billing_cycle" data-measure-cycle="yearly" onClick={()=>setCycle('yearly')}>{t('سنوي','Yearly')}</button>
   </div>
  </section>

  <section className={styles.plans} aria-label={t('الباقات المتاحة','Available plans')}>
   {plans.map(plan=>{const yearly=cycle==='yearly';const perMonth=Math.round(plan.annualMinor/12/100).toLocaleString('en-US');return <article key={plan.id} className={styles.card} data-plan={plan.id} data-featured={plan.id===featured}>
    <h2>{plan.name}</h2>
    <p className={styles.price}><strong>{yearly?money(plan.annualMinor):money(plan.monthlyMinor)}</strong><span>{yearly?t('ج.م / سنويًا','EGP / year'):t('ج.م / شهريًا','EGP / month')}</span></p>
    <p className={styles.annual}>{keepUnits(yearly?t(`${perMonth} ج.م شهريًا عند الدفع السنوي`,`${perMonth} EGP per month when paid yearly`):t(`أو ${money(plan.annualMinor)} ج.م سنويًا`,`or ${money(plan.annualMinor)} EGP per year`))}</p>
    {/* The saving is arithmetic on the two prices this card already prints, never a typed number: a visitor can
        check it with the numbers above it, and the yearly total stays visible beside it. */}
    {(()=>{const savings=plan.monthlyMinor*12-plan.annualMinor;return savings>0?<p className={styles.savings}>{t(`توفير ${money(savings)} ج.م في السنة — الإجمالي السنوي ${money(plan.annualMinor)} ج.م`,`Save ${money(savings)} EGP a year - the yearly total is ${money(plan.annualMinor)} EGP`)}</p>:null;})()}
    <p className={styles.extraBranch}>{t(`إضافة فرع: ${money(plan.extraBranchMinor)} ج.م شهريًا`,`Extra branch: ${money(plan.extraBranchMinor)} EGP a month`)}</p>
    <ul className={styles.limits}>
     <li><Building2 size={16}/>{t('الفروع','Branches')}<b>{limitCount(plan.limits.branches)}</b></li>
     <li><Users size={16}/>{t('الأعضاء','Members')}<b>{limitCount(plan.limits.members)}</b></li>
     <li><UserCog size={16}/>{t('الموظفون','Staff')}<b>{limitCount(plan.limits.staff)}</b></li>
    </ul>
    <ul className={styles.features}>
     {featureOrder.map(key=>{const on=plan.features[key];return <li key={key} data-on={on}>{on?<Check size={16}/>:<X size={16}/>}{t(featureLabel[key].ar,featureLabel[key].en)}</li>;})}
    </ul>
    <Link className={styles.cardAction} data-measure-plan={plan.id} href={trialHref}>{t('جرّب 14 يوم مجانًا','Try 14 days free')}</Link>
   </article>;})}
  </section>

  {examplePlan&&exampleMonthly&&exampleYearly&&<p className={styles.extraNote}>{keepUnits(t(`مثال محسوب: ${examplePlan.name} + فرع إضافي = ${money(examplePlan.monthlyMinor)} + ${money(examplePlan.extraBranchMinor)} = ${money(exampleMonthly.totalMinor)} ج.م شهريًا، أو ${money(exampleYearly.totalMinor)} ج.م سنويًا.`,`Worked example: ${examplePlan.name} + one extra branch = ${money(examplePlan.monthlyMinor)} + ${money(examplePlan.extraBranchMinor)} = ${money(exampleMonthly.totalMinor)} EGP a month, or ${money(exampleYearly.totalMinor)} EGP a year.`))}</p>}

  {/* The one gift the product can actually deliver: the legacy import is a built feature
      (legacy.import, the «نقل البيانات القديمة» tab), not a promise of human setup. Installation and
      staff training are not services GymEG performs, so they are never called gifts here. */}
  <p className={styles.gift}>{t('تحويل بيانات ناديك القديمة علينا — مجانًا مع أي باقة','Moving your old club data is on us - free with any plan')}</p>
  {plans[0]&&<p className={styles.extraNote}>{t(`كل فرع زيادة عن عدد فروع باقتك: ${money(plans[0].extraBranchMinor)} ج.م شهريًا، وبيتحسب على نفس أساس الباقة في الدفع السنوي.`,`Every branch past your plan's count: ${money(plans[0].extraBranchMinor)} EGP a month, billed on the same basis as the plan when you pay yearly.`)}</p>}
  <section className={styles.trust} aria-label={t('ضمانات','Assurances')}>
   <div><Lock size={16}/><b>{t('بياناتك ملكك','Your data is yours')}</b><span>{t('نسخة احتياطية مشفّرة يوميًا من GymEG، وتصدير كامل لبياناتك في أي وقت.','A daily encrypted backup by GymEG, and a full export of your data at any time.')}</span></div>
   <div><Languages size={16}/><b>{t('عربي وإنجليزي','Arabic and English')}</b><span>{t('الواجهة والتقارير والفواتير بلغتين، من اليمين لليسار ومن اليسار لليمين.','The interface, reports and invoices in both languages, right-to-left and left-to-right.')}</span></div>
   <div><Cloud size={16}/><b>{t('ويب وويندوز وأندرويد','Web, Windows and Android')}</b><span>{t('نفس الحساب ونفس الصلاحيات على كل جهاز.','The same account and the same permissions on every device.')}</span></div>
   <div><Headphones size={16}/><b>{t('دعم بالعربي','Support in Arabic')}</b><span>{t('طلبات من حساب النادي وتطبيق دعم مستقل.','Requests from the club account and a dedicated support app.')}</span></div>
  </section>

  <section className={styles.matrix}>
   <h2>{t('إيه اللي في كل باقة','What each plan includes')}</h2>
   <table>
    <thead><tr><th scope="col">{t('الميزة','Feature')}</th>{plans.map(plan=><th key={plan.id} scope="col">{plan.name}</th>)}</tr></thead>
    <tbody>
     <tr><th scope="row"><span>{t('النظام كامل','The whole system')}</span><small>{t('الأعضاء والاشتراكات والحضور والتحصيل والمخزون والفروع والتقارير وتطبيقات الويب وويندوز وأندرويد.','Members, memberships, attendance, collections, stock, branches, reports and the web, Windows and Android apps.')}</small></th>{plans.map(plan=><td key={plan.id} data-plan={plan.name}><Check size={17} aria-label={t('موجودة','Included')}/></td>)}</tr>
     {featureOrder.map(key=><tr key={key}><th scope="row"><span>{t(featureLabel[key].ar,featureLabel[key].en)}</span><small>{t(featureLabel[key].bodyAr,featureLabel[key].bodyEn)}</small></th>{plans.map(plan=><td key={plan.id} data-plan={plan.name}>{plan.features[key]?<Check size={17} aria-label={t('موجودة','Included')}/>:<X size={17} aria-label={t('غير موجودة','Not included')}/>}</td>)}</tr>)}
     <tr><th scope="row"><span>{t('إضافة فرع','Extra branch')}</span><small>{t('لكل فرع فوق عدد فروع الباقة، شهريًا. السنوي عشرة شهور.','For each branch past the plan’s branch count, a month. The yearly price is ten months.')}</small></th>{plans.map(plan=><td key={plan.id} data-plan={plan.name}>{t(`${money(plan.extraBranchMinor)} ج.م`,`${money(plan.extraBranchMinor)} EGP`)}</td>)}</tr>
    </tbody>
   </table>
   <p className={styles.note}>{t('الأسعار بالجنيه المصري قبل أي ضريبة أو رسوم تحويل. الحدود قابلة للزيادة باتفاق، والترقية أو التنزيل بنفس الحساب وبنفس البيانات.','Prices are in Egyptian pounds before any tax or transfer fee. Limits can be raised by agreement, and you can move up or down on the same account and the same data.')}</p>
  </section>

  <section className={styles.cta}>
   <Zap size={22}/>
   <div><h2>{t('جرّب 14 يوم مجانًا','Try 14 days free')}</h2><p>{t('من غير كارت ومن غير دفع. ابدأ بنادي واحد، ولو عايز باقة أكبر بنقل بياناتك معاك.','No card and no payment. Start with one club, and if you move to a bigger plan your data comes with you.')}</p></div>
   <Link className={styles.primary} href={trialHref}>{t('ابدأ الآن','Start now')}{en?<ArrowRight size={17}/>:<ArrowLeft size={17}/>}</Link>
  </section>

  <section className={styles.faq}>
   <h2>{t('أسئلة قبل ما تبدأ','Before you start')}</h2>
   <div><h3>{t('إمتى أدفع؟','When do I pay?')}</h3><p>{t('التجربة 14 يوم من غير دفع. بعد كده التفعيل باتفاق مكتوب مع الدعم، ومفيش خصم تلقائي من غير موافقتك.','The trial is 14 days with no payment. After that, activation is by written agreement with support, and nothing is charged automatically without your approval.')}</p></div>
   <div><h3>{t('أقدر ألغي؟','Can I cancel?')}</h3><p>{t('أيوه، في أي وقت من حساب النادي. الإلغاء بيوقف التجديد، وبيفضل حسابك شغال لحد آخر فترة مدفوعة.','Yes, at any time from the club account. Cancelling stops the renewal and the account keeps working to the end of the paid period.')}</p></div>
   <div><h3>{t('الاسترداد؟','Refunds?')}</h3><p>{t('الاسترداد بيتظبط على شروط الخدمة المكتوبة، وبنوضح المبلغ قبل التفعيل. تقدر تقرا ','Refunds follow the written terms of service, and the amount is shown before activation. You can read ')}<Link href={termLink}>{t('شروط الخدمة','the terms of service')}</Link>{t(' قبل أي دفع.',' before paying anything.')}</p></div>
   <div><h3>{t('أقدر أغير الباقة؟','Can I change plan?')}</h3><p>{t('أيوه، ترقية أو تنزيل بنفس الحساب وبنفس البيانات، والحدود الجديدة بتطبق من يوم التغيير.','Yes, up or down on the same account and the same data, and the new limits apply from the day of the change.')}</p></div>
   <div><h3>{t('الأسعار شاملة الضريبة؟','Do the prices include tax?')}</h3><p>{t('لأ، الأسعار بالجنيه المصري قبل أي ضريبة أو رسوم تحويل، وأي مبلغ إضافي بيتوضح قبل التفعيل.','No. Prices are in Egyptian pounds before any tax or transfer fee, and any extra amount is shown before activation.')}</p></div>
  </section>

  <PublicFooter en={en}/>
  <PublicAssistantEmbed en={en}/>
 </main>;
}
