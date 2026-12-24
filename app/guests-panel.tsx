'use client';
import {useState,type FormEvent} from 'react';
import {displayDate} from './lib/display-date';
import type {GymState,Operation} from './lib/domain';
import ConfirmButton from '../components/ui/confirm-button';

type Props={state:GymState;branch:string;ar:boolean;busy:boolean;today:string;mutate:(op:Omit<Operation,'branch'>&{type:string})=>Promise<boolean>};

/** Guest invitations and company accounts.
 *  A guest is a real member record with a short expiry and a named inviter, so the door
 *  staff can check them in and the owner can still see who let them in and why.
 *  A company is one account with its own agreed price per member; billing it never
 *  rewrites anyone else's membership price. */
export default function GuestsPanel({state:s,branch,ar,busy,today,mutate}:Props){
 const t=(a:string,e:string)=>ar?a:e;
 const [working,setWorking]=useState(false);
 const [notice,setNotice]=useState('');
 const money=(v:number)=>new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB',{style:'currency',currency:s.settings.currency}).format(v/100);
 const members=s.members.filter(m=>m.branch===branch&&!m.archived);
 const guests=(s.guests??[]).filter(g=>g.branch===branch);
 const companies=(s.companies??[]).filter(c=>c.branch===branch);

 async function invite(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(working||busy)return;
  const form=e.currentTarget;
  const f=new FormData(form);
  const memberId=crypto.randomUUID();
  setNotice('');setWorking(true);
  try{
   const registered=await mutate({type:'member.register',memberId,name:String(f.get('name')??''),phone:String(f.get('phone')??''),gender:String(f.get('gender')??'unspecified'),joined:today,expires:today,consent:true,code:''});
   if(!registered)return;
   const invited=await mutate({type:'guest.invite',member:memberId,days:Number(f.get('days')),note:String(f.get('note')??'')});
   if(invited){form.reset();setNotice(t('تم تسجيل الضيف ودعوته. يقدر يدخل لحد تاريخ الانتهاء.','Guest registered and invited. They can enter until the invitation ends.'));}
  }finally{setWorking(false);}
 }
 async function saveCompany(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(working||busy)return;
  const form=e.currentTarget;
  const f=new FormData(form);
  setNotice('');setWorking(true);
  try{
   const ok=await mutate({type:'company.save',name:String(f.get('name')??''),contact:String(f.get('contact')??''),phone:String(f.get('phone')??''),seats:Number(f.get('seats')??0),minor:Math.round(Number(f.get('price')??0)*100)});
   if(ok){form.reset();setNotice(t('تم حفظ حساب الشركة بسعرها المتفق عليه.','Company account saved with its agreed price.'));}
  }finally{setWorking(false);}
 }
 async function assign(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(working||busy)return;
  const form=e.currentTarget;
  const f=new FormData(form);
  setNotice('');setWorking(true);
  try{
   const ok=await mutate({type:'company.assign',id:String(f.get('company')??''),member:String(f.get('member')??''),paid:Math.round(Number(f.get('paid')??0)*100),method:String(f.get('method')??'cash'),due:today});
   if(ok)setNotice(t('تم ربط العضو بالشركة وإصدار فاتورة بسعر الشركة.','Member linked to the company and invoiced at the company price.'));
   else setNotice(t('لا توجد فاتورة جديدة: العضو مربوط بالشركة، وفاتورة اليوم بنفس الشركة موجودة بالفعل.','No new invoice: the member is already linked and this company already has an invoice for that due date.'));
  }finally{setWorking(false);}
 }

 return <>
  <section className="card">
   <h2>{t('دعوة ضيف','Guest invitation')}</h2>
   <p className="small">{t('الضيف بيتسجل بعضوية قصيرة بتاريخ انتهاء واضح، واسم اللي دعاه محفوظ. يقدر يسجل حضوره عادي، وبيوقف لوحده في التاريخ المحدد.','A guest gets a short membership with a clear end date and a recorded inviter. They can check in normally and the access ends by itself on that date.')}</p>
   {notice&&<p className="operation-notice" role="status">{notice}</p>}
   <form onSubmit={e=>void invite(e)}>
    <label>{t('اسم الضيف','Guest name')}<input name="name" required maxLength={150}/></label>
    <div className="form-row">
     <label>{t('الهاتف','Phone')}<input name="phone" required maxLength={40} inputMode="tel"/></label>
     <label>{t('النوع','Gender')}<select name="gender" defaultValue="unspecified"><option value="male">{t('رجل','Man')}</option><option value="female">{t('سيدة','Woman')}</option><option value="unspecified">{t('غير محدد','Not specified')}</option></select></label>
    </div>
    <div className="form-row">
     <label>{t('عدد الأيام','Days')}<input name="days" type="number" min={1} max={30} defaultValue={1} required/></label>
     <label>{t('ملاحظة — مين دعاه وليه','Note — who invited them, why')}<input name="note" maxLength={200}/></label>
    </div>
    <button className="button primary" disabled={busy||working}>{t('تسجيل الضيف ودعوته','Register and invite guest')}</button>
   </form>
   <div className="plan-list">{guests.slice().reverse().map(g=>{const m=members.find(x=>x.id===g.member);return <div className="preference-row" key={g.id}>
    <span><b>{m?m.name:t('عضو محذوف','Removed member')}</b><small>{g.days} {t('يوم','days')} · {t('حتى','until')} {displayDate(g.expires)} · {g.note||t('بدون ملاحظة','no note')}{g.revoked?` · ${t('ملغاة','revoked')}`:''}</small></span>
    {!g.revoked&&<ConfirmButton question={m?t(`إلغاء دعوة ${m.name}؟`,'Revoke this guest invitation?'):t('إلغاء الدعوة؟','Revoke this guest invitation?')} detail={t('الدعوة هتتشال ومش هينفع العضو يدخل بيها.','The invitation is withdrawn and cannot be used.')} irreversible confirmLabel={t('الغي','Revoke')} className="text-button" disabled={busy||working} onConfirm={()=>void mutate({type:'guest.revoke',id:g.id})}>{t('إلغاء الدعوة','Revoke')}</ConfirmButton>}
   </div>;})}</div>
   {!guests.length&&<p className="muted small">{t('لا توجد دعوات ضيوف بعد.','No guest invitations yet.')}</p>}
  </section>
  <section className="card">
   <h2>{t('حسابات الشركات','Company accounts')}</h2>
   <p className="small">{t('الشركة ليها سعر متفق عليه لكل عضو، وبتتحاسب كحساب واحد. ربط عضو بالشركة بيعمل فاتورة بسعر الشركة، مش بسعر الباقة العادية.','A company has its own agreed price per member and is billed as one account. Linking a member invoices them at the company price, not the walk-in plan price.')}</p>
   <form onSubmit={e=>void saveCompany(e)}>
    <label>{t('اسم الشركة','Company name')}<input name="name" required maxLength={150}/></label>
    <div className="form-row">
     <label>{t('مسؤول التواصل','Contact person')}<input name="contact" maxLength={150}/></label>
     <label>{t('هاتف التواصل','Contact phone')}<input name="phone" maxLength={40} inputMode="tel"/></label>
    </div>
    <div className="form-row">
     <label>{t('عدد المقاعد','Seats')}<input name="seats" type="number" min={0} max={10000} defaultValue={0}/></label>
     <label>{t('السعر المتفق عليه للعضو','Agreed price per member')} ({s.settings.currency})<input name="price" type="number" min={0} step="0.01" defaultValue={0}/></label>
    </div>
    <button className="button primary" disabled={busy||working}>{t('حفظ حساب الشركة','Save company')}</button>
   </form>
   <div className="plan-list">{companies.map(c=><div className="preference-row" key={c.id}>
    <span><b>{c.name}</b><small>{c.minor?money(c.minor):t('بدون سعر بعد','no price yet')} · {t('مقاعد','seats')} {c.seats} · {t('أعضاء مربوطون','linked members')} {c.members.length}{c.contact?` · ${c.contact}`:''}{c.archived?` · ${t('مؤرشفة','archived')}`:''}</small></span>
    <ConfirmButton question={c.archived?t(`استعادة ${c.name}؟`,`Restore ${c.name}?`):t(`أرشفة ${c.name}؟`,`Archive ${c.name}?`)} irreversible={!c.archived} confirmLabel={c.archived?t('استعادة','Restore'):t('أرشفة','Archive')} className="text-button" disabled={busy||working} onConfirm={()=>void mutate({type:'company.archive',id:c.id})}>{c.archived?t('استعادة','Restore'):t('أرشفة','Archive')}</ConfirmButton>
   </div>)}</div>
   {!companies.length&&<p className="muted small">{t('لا توجد شركات مسجلة بعد.','No company accounts yet.')}</p>}
   {companies.some(c=>!c.archived)&&<form onSubmit={e=>void assign(e)}>
    <h3>{t('ربط عضو بشركة','Link a member to a company')}</h3>
    <div className="form-row">
     <label>{t('الشركة','Company')}<select name="company" required>{companies.filter(c=>!c.archived).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
     <label>{t('العضو','Member')}<select name="member" required><option value="">{t('اختر عضوًا','Choose member')}</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
    </div>
    <div className="form-row">
     <label>{t('المدفوع الآن','Paid now')} ({s.settings.currency})<input name="paid" type="number" min={0} step="0.01" defaultValue={0}/></label>
     <label>{t('وسيلة الدفع','Payment method')}<select name="method"><option value="cash">{t('نقدي','Cash')}</option><option value="card">{t('بطاقة','Card')}</option><option value="transfer">{t('تحويل','Transfer')}</option></select></label>
    </div>
    <button className="button primary" disabled={busy||working}>{t('ربط وإصدار فاتورة','Link and invoice')}</button>
   </form>}
  </section>
 </>;
}
