'use client';
import {keepUnits} from './lib/number-text';
import {useState,type FormEvent} from 'react';
import {Building2,Check,Info,Users,UserCog,X} from 'lucide-react';

export type PlanDraft={id:string;name:string;currency:string;monthly:string;annual:string;branches:string;members:string;staff:string;features:{pulse:boolean;whatsappAutomation:boolean;gates:boolean;sms:boolean;allBranchReports:boolean;activityExport:boolean;customPermissions:boolean}};
type Plan={id:string;name:string;currency:string;monthly_minor:number|null;annual_minor:number|null;limits:{branches:number;members:number;staff:number};features?:{pulse?:boolean;whatsappAutomation?:boolean;gates?:boolean;sms?:boolean;allBranchReports?:boolean;activityExport?:boolean;customPermissions?:boolean};published:boolean;revision:number};
type Values=Record<string,FormDataEntryValue>;
const toInput=(minor:number|null)=>minor===null?'':String(Math.round(minor)/100);
const draftOf=(plan:Plan):PlanDraft=>({id:plan.id,name:plan.name,currency:plan.currency,monthly:toInput(plan.monthly_minor),annual:toInput(plan.annual_minor),branches:String(plan.limits.branches),members:String(plan.limits.members),staff:String(plan.limits.staff),features:{pulse:plan.features?.pulse===true,whatsappAutomation:plan.features?.whatsappAutomation===true,gates:plan.features?.gates===true,sms:plan.features?.sms===true,allBranchReports:plan.features?.allBranchReports===true,activityExport:plan.features?.activityExport===true,customPermissions:plan.features?.customPermissions===true}});
const minorFromInput=(value:FormDataEntryValue|undefined)=>{const number=Number(String(value??'').replace(',','.'));return Number.isFinite(number)&&number>=0?Math.round(number*100):null;};

// The convert callback the panel already sends with every plan save.
export const convertPlanValues=(values:Values,published:boolean)=>({...values,published,limits:{branches:Number(values.branches),members:Number(values.members),staff:Number(values.staff)},monthly:minorFromInput(values.monthly),annual:minorFromInput(values.annual),perpetual:null,maintenance:null,features:{pulse:values.feature_pulse==='on',whatsappAutomation:values.feature_whatsappAutomation==='on',gates:values.feature_gates==='on',sms:values.feature_sms==='on',allBranchReports:values.feature_allBranchReports==='on',activityExport:values.feature_activityExport==='on',customPermissions:values.feature_customPermissions==='on'}});

const limitHelp={branches:{ar:'لو النادي حاول يضيف فرع زيادة، الإضافة بتترفض ورسالة بتوضح إنه وصل لحد الفروع في باقته.',en:'If a club tries to add one more branch, the addition is refused with a message that it reached its plan limit.'},members:{ar:'لو عدد الأعضاء وصل للحد، تسجيل عضو جديد بيترفض برسالة واضحة، والأعضاء الحاليين بيفضلوا شغالين.',en:'When the member count reaches the limit, registering a new member is refused with a clear message and existing members keep working.'},staff:{ar:'لو الفريق وصل للحد، دعوة موظف جديد بتترفض وبيظهر إنه لازم يزود الحد أو يرقّي الباقة.',en:'When the team reaches the limit, inviting another staff member is refused and the club is told to raise the limit or move up a plan.'}};
const featureHelp={sms:{ar:'رسالة قصيرة من النظام لرقم العضو عند الحضور والتجديد والمتابعة.',en:'Short messages from the system to the member number for attendance, renewal and follow-up.'},pulse:{ar:'قائمة متابعة تلقائية بمن ينتهي قريبًا ومن غاب ومن تأخر في السداد، باعتماد من النادي.',en:'An automatic follow-up queue of who is ending soon, who went quiet and who is behind, approved by the club.'},whatsappAutomation:{ar:'رسائل واتساب بقواعد من رقم النادي لمن وافق على الاستلام.',en:'Rule-based WhatsApp messages from the club number to members who opted in.'},gates:{ar:'ربط بوابات الدخول بالنظام لتفتح ببطاقة العضو وتُسجّل الحضور.',en:'Connecting entry gates so they open with the member pass and record attendance.'},allBranchReports:{ar:'تقرير واحد بكل الفروع، صف لكل فرع وإجمالي، يتحمّل Excel.',en:'One report across every branch, a row per branch plus a total, exported to Excel.'},activityExport:{ar:'تنزيل سجل النشاط للفترة اللي تختارها كملف CSV.',en:'Download the activity log for the period you choose as a CSV.'},customPermissions:{ar:'صلاحيات لكل موظف على حدة: أي فرع، وأي شاشة، وأي عملية.',en:'Per-staff permissions: which branch, which screen and which action.'}};

function PlanCard({plan,busy,submit,t}:{plan:Plan;busy:boolean;submit:(event:FormEvent<HTMLFormElement>,body:Record<string,unknown>,convert?:(values:Values)=>Record<string,unknown>)=>void;t:(ar:string,en:string)=>string}){
 const [draft,setDraft]=useState<PlanDraft>(()=>draftOf(plan));
 const original=draftOf(plan);
 const set=(patch:Partial<PlanDraft>)=>setDraft(current=>({...current,...patch}));
 const setFeature=(key:keyof PlanDraft['features'])=>setDraft(current=>({...current,features:{...current.features,[key]:!current.features[key]}}));
 const changes:string[]=[];
 if(draft.monthly!==original.monthly)changes.push(t(`السعر الشهري: ${original.monthly||'—'} ← ${draft.monthly||'—'} جنيه`,`Monthly price: ${original.monthly||'—'} → ${draft.monthly||'—'} EGP`));
 if(draft.annual!==original.annual)changes.push(t(`السعر السنوي: ${original.annual||'—'} ← ${draft.annual||'—'} جنيه`,`Annual price: ${original.annual||'—'} → ${draft.annual||'—'} EGP`));
 for(const key of ['branches','members','staff'] as const)if(draft[key]!==original[key])changes.push(t(`حد ${key==='branches'?'الفروع':key==='members'?'الأعضاء':'الموظفين'}: ${original[key]} ← ${draft[key]}`,`${key==='branches'?'Branch':key==='members'?'Member':'Staff'} limit: ${original[key]} → ${draft[key]}`));
 for(const key of ['sms','pulse','whatsappAutomation','gates','allBranchReports','activityExport','customPermissions'] as const)if(draft.features[key]!==original.features[key])changes.push(t(`${key==='sms'?'رسائل SMS':key==='pulse'?'Pulse':key==='whatsappAutomation'?'واتساب تلقائي':'البوابات'} ${draft.features[key]?'تتضاف':'تتشال'}`,`${key==='sms'?'SMS':key==='pulse'?'Pulse':key==='whatsappAutomation'?'WhatsApp automation':'Gates'} ${draft.features[key]?'added':'removed'}`));
 const priceText=keepUnits(draft.monthly?`${Number(draft.monthly).toLocaleString('en-US')} ${t('ج.م / شهريًا','EGP / month')}`:t('بدون سعر','No price'));
 return <form className="commercial-plan-editor" onSubmit={event=>submit(event,{action:'plan',id:plan.id,revision:plan.revision},values=>convertPlanValues(values,plan.published))}>
  <header className="plan-editor-head"><h3>{draft.name} <small>{plan.id}</small></h3><span className="plan-state">{plan.published?t('منشورة','Published'):t('غير منشورة','Not published')}</span></header>
  <p className="form-note">{t('اللي تكتبه هنا هو اللي النادي بيشوفه: السعر في صفحة الأسعار، والحدود في لحظة الاستخدام.','What you set here is what the club gets: the price on the public page and the limits at the moment of use.')}</p>

  <fieldset className="plan-section"><legend>{t('السعر','Price')}</legend>
   <label>{t('الاسم الظاهر','Display name')}<input name="name" value={draft.name} maxLength={100} required onChange={event=>set({name:event.target.value})}/></label>
   <label>{t('العملة','Currency')}<input name="currency" value={draft.currency} maxLength={3} required onChange={event=>set({currency:event.target.value})}/></label>
   <label>{t('السعر الشهري (جنيه)','Monthly price (EGP)')}<input name="monthly" type="number" min="0" step="0.01" value={draft.monthly} required onChange={event=>set({monthly:event.target.value})}/></label>
   <label>{t('السعر السنوي (جنيه)','Annual price (EGP)')}<input name="annual" type="number" min="0" step="0.01" value={draft.annual} required onChange={event=>set({annual:event.target.value})}/></label>
   <p className="field-help"><Info size={14}/>{t('الأسعار بتظهر على صفحة الباقات العامة، والسعر السنوي بيظهر كأنه سعر شهري مخفّض.','Prices show on the public pricing page, and the yearly price is shown as a lower monthly figure.')}</p>
  </fieldset>

  <fieldset className="plan-section"><legend>{t('الحدود','Limits')}</legend>
   {(['branches','members','staff'] as const).map(key=><div className="plan-limit" key={key}>
    <label>{key==='branches'?<Building2 size={15}/>:key==='members'?<Users size={15}/>:<UserCog size={15}/>}{key==='branches'?t('الفروع','Branches'):key==='members'?t('الأعضاء','Members'):t('الموظفون','Staff')}<input name={key} type="number" min="0" value={draft[key]} required onChange={event=>set({[key]:event.target.value} as Partial<PlanDraft>)}/></label>
    <p className="field-help"><Info size={14}/>{t(limitHelp[key].ar,limitHelp[key].en)}</p>
   </div>)}
  </fieldset>

  <fieldset className="plan-section"><legend>{t('المميزات المشمولة','Included features')}</legend>
   {(['sms','pulse','whatsappAutomation','gates','allBranchReports','activityExport','customPermissions'] as const).map(key=><div className="plan-feature" key={key}>
    <label><input type="checkbox" name={`feature_${key}`} checked={draft.features[key]} onChange={()=>setFeature(key)}/>{key==='sms'?t('رسائل SMS','SMS messages'):key==='pulse'?t('Pulse — متابعة الأعضاء','Pulse — member follow-up'):key==='whatsappAutomation'?t('واتساب تلقائي','Automated WhatsApp'):t('البوابات','Gates')}</label>
    <p className="field-help"><Info size={14}/>{t(featureHelp[key].ar,featureHelp[key].en)}</p>
   </div>)}
  </fieldset>

  <div className="plan-preview" aria-live="polite">
   <p className="plan-preview-label">{t('معاينة زي ما هتظهر على صفحة الباقات','Preview of the public pricing card')}</p>
   <div className="plan-preview-card">
    <strong>{draft.name}</strong>
    <p>{priceText}</p>
    <ul><li>{t('الفروع','Branches')}: {draft.branches}</li><li>{t('الأعضاء','Members')}: {draft.members}</li><li>{t('الموظفون','Staff')}: {draft.staff}</li></ul>
    <ul>{(['sms','pulse','whatsappAutomation','gates','allBranchReports','activityExport','customPermissions'] as const).map(key=><li key={key}>{draft.features[key]?<Check size={14}/>:<X size={14}/>}{key==='sms'?'SMS':key==='pulse'?'Pulse':key==='whatsappAutomation'?t('واتساب تلقائي','WhatsApp'):t('البوابات','Gates')}</li>)}</ul>
   </div>
  </div>

  <div className="plan-confirm">
   <p><b>{t('ما سيتغيّر للأندية على هذه الباقة:','What changes for clubs on this plan:')}</b> {changes.length?changes.join(' · '):t('لا تغيير حتى تعدّل شيئًا.','Nothing until you change something.')}</p>
   <p className="form-note">{t('الحفظ بيسري فورًا على كل نادي على الباقة دي. لا رجوع تلقائي، فتأكد من الأرقام قبل الحفظ.','Saving applies immediately to every club on this plan. There is no automatic rollback, so check the numbers first.')}</p>
   <button type="submit" className="button primary" disabled={busy}>{t('حفظ الباقة','Save plan')}</button>
  </div>
 </form>;
}

export default function PlanEditor({plans,busy,submit,t}:{plans:Plan[];busy:boolean;submit:(event:FormEvent<HTMLFormElement>,body:Record<string,unknown>,convert?:(values:Values)=>Record<string,unknown>)=>void;t:(ar:string,en:string)=>string}){
 return <div className="plan-editor-grid">{plans.filter(plan=>plan.published&&plan.id!=='custom').map(plan=><PlanCard key={plan.id} plan={plan} busy={busy} submit={submit} t={t}/>)}</div>;
}
