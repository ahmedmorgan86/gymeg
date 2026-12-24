'use client';
import {useState,type FormEvent} from 'react';
import type {GymState,Operation} from './lib/domain';
import {ADDON_CATEGORIES,addonCategoryLabels} from './lib/addons';
import ConfirmButton from '../components/ui/confirm-button';

type Props={state:GymState;branch:string;ar:boolean;busy:boolean;today:string;mutate:(op:Omit<Operation,'branch'>&{type:string})=>Promise<boolean>};

/** Prices and sells the club's extras (pool, sauna, nutrition, rehab) beside the plans.
 *  An extra is invoiced under its own name at its own price, so the receipt and the dues
 *  list never confuse it with a membership. */
export default function AddonsPanel({state:s,branch,ar,busy,today,mutate}:Props){
 const t=(a:string,e:string)=>ar?a:e;
 const [editing,setEditing]=useState<string|null>(null);
 const [working,setWorking]=useState(false);
 const [notice,setNotice]=useState('');
 const addons=(s.addons??[]).filter(a=>a.branch===branch);
 const edited=addons.find(a=>a.id===editing);
 const members=s.members.filter(m=>m.branch===branch&&!m.archived);
 const money=(v:number)=>new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB',{style:'currency',currency:s.settings.currency}).format(v/100);
 const sold=(s.invoices??[]).filter(i=>i.branch===branch&&i.addon&&!i.voided);
 const soldTotal=sold.reduce((n,i)=>n+i.total,0);

 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(working||busy)return;
  const f=new FormData(e.currentTarget);
  setNotice('');setWorking(true);
  try{
   const ok=await mutate({type:'addon.save',id:edited?.id,name:f.get('name'),category:f.get('category'),minor:Math.round(Number(f.get('price'))*100)});
   if(ok){setEditing(null);setNotice(t('تم حفظ الإضافة في الكتالوج.','Extra saved to the catalogue.'));}
  }finally{setWorking(false);}
 }
 async function sell(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(working||busy)return;
  const form=e.currentTarget;
  const f=new FormData(form);
  const paid=Math.round(Number(f.get('paid'))*100);
  setNotice('');setWorking(true);
  try{
   const ok=await mutate({type:'addon.sell',id:f.get('addon'),member:f.get('member'),paid,method:f.get('method'),due:today});
   if(ok){form.reset();setNotice(t('تم إنشاء فاتورة مستقلة للإضافة.','A separate invoice for the extra was created.'));}
   else setNotice(t('لا يوجد بيع جديد: نفس الإضافة بيعت لنفس العضو بنفس المبلغ في آخر دقيقتين. لو ده بيع تاني فعلاً، استنى دقيقتين أو غيّر المبلغ.','No new sale: the same extra was sold to this member for the same amount in the last two minutes. If this is a real second sale, wait two minutes or change the amount.'));
  }finally{setWorking(false);}
 }

 return <section className="card">
  <h2>{t('كتالوج الإضافات','Extras catalogue')}</h2>
  <p className="small">{t('السباحة والساونا والتغذية والتأهيل تُسعّر هنا لوحدها، وتُفوتر كبند مستقل بسعرها هي، لا بسعر الاشتراك.','Pool, sauna, nutrition and rehab are priced here on their own and invoiced as their own line at their own price, never the membership price.')}</p>
  {notice&&<p className="operation-notice" role="status">{notice}</p>}
  <form key={editing??'new-addon'} onSubmit={e=>void save(e)}>
   <label>{t('اسم الإضافة','Extra name')}<input name="name" defaultValue={edited?.name} required maxLength={150}/></label>
   <div className="form-row">
    <label>{t('النوع','Type')}<select name="category" defaultValue={edited?.category??'pool'}>{ADDON_CATEGORIES.map(c=><option key={c} value={c}>{t(addonCategoryLabels[c].ar,addonCategoryLabels[c].en)}</option>)}</select></label>
    <label>{t('السعر','Price')} ({s.settings.currency})<input name="price" type="number" step="0.01" min="0.01" defaultValue={edited?edited.minor/100:undefined} required/></label>
   </div>
   <button className="button primary" disabled={busy||working}>{t('حفظ الإضافة','Save extra')}</button>
   {editing&&<button type="button" className="button secondary" onClick={()=>setEditing(null)}>{t('إضافة جديدة','New extra')}</button>}
  </form>
  {!addons.length&&<p className="muted small">{t('لا توجد إضافات بعد.','No extras yet.')}</p>}
  <div className="plan-list">{addons.map(a=><div className="preference-row" key={a.id}>
   <span><b>{a.name}</b><small>{t(addonCategoryLabels[a.category].ar,addonCategoryLabels[a.category].en)} · {money(a.minor)}{a.archived?t(' · مؤرشفة',' · archived'):''}</small></span>
   <button className="text-button" disabled={busy} onClick={()=>setEditing(a.id)}>{t('تعديل','Edit')}</button>
   <ConfirmButton question={a.archived?t(`استعادة ${a.name}؟`,`Restore ${a.name}?`):t(`أرشفة ${a.name}؟`,`Archive ${a.name}?`)} irreversible={!a.archived} confirmLabel={a.archived?t('استعادة','Restore'):t('أرشفة','Archive')} className="text-button" disabled={busy} onConfirm={()=>void mutate({type:'addon.archive',id:a.id})}>{a.archived?t('استعادة','Restore'):t('أرشفة','Archive')}</ConfirmButton>
  </div>)}</div>
  {!!addons.filter(a=>!a.archived).length&&<>
   <h3>{t('بيع إضافة','Sell an extra')}</h3>
   <form onSubmit={e=>void sell(e)}>
    <label>{t('العضو','Member')}<select name="member" required><option value="">{t('اختر عضوًا','Choose member')}</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
    <div className="form-row">
     <label>{t('الإضافة','Extra')}<select name="addon" required>{addons.filter(a=>!a.archived).map(a=><option key={a.id} value={a.id}>{a.name} · {money(a.minor)}</option>)}</select></label>
     <label>{t('المدفوع الآن','Paid now')}<input name="paid" type="number" min={0} step="0.01" defaultValue={0} required/></label>
    </div>
    <label>{t('وسيلة الدفع','Payment method')}<select name="method"><option value="cash">{t('نقدي','Cash')}</option><option value="card">{t('بطاقة','Card')}</option><option value="transfer">{t('تحويل','Transfer')}</option></select></label>
    <button className="button primary" disabled={busy||working}>{t('فوترة الإضافة','Invoice the extra')}</button>
   </form>
   <p className="small">{t('تُنشأ فاتورة باسم الإضافة، والباقي يظهر في المستحقات.','An invoice named after the extra is created; any balance shows in outstanding dues.')}</p>
  </>}
  {!!sold.length&&<p className="small">{t('مبيعات الإضافات','Extras sold')}: {sold.length} · {money(soldTotal)}</p>}
 </section>;
}
