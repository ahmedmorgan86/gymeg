'use client';
import DateField from './date-field';
import {useState,type FormEvent} from 'react';
import type {GymState,Operation} from './lib/domain';
import type {Promotion} from './lib/extensions';
import ConfirmButton from '../components/ui/confirm-button';
type Props={state:GymState;branch:string;ar:boolean;busy:boolean;today:string;mutate:(op:Omit<Operation,'branch'>&{type:string})=>Promise<boolean>};
export function promotionValid(p:Promotion,today:string){return !p.archived&&today>=p.from&&today<=p.to&&(p.maxUses===null||p.uses<p.maxUses);}
export default function PromotionsPanel({state:s,branch,ar,busy,today,mutate}:Props){
 const t=(a:string,e:string)=>ar?a:e,[editing,setEditing]=useState<string|null>(null),[kind,setKind]=useState<'percent'|'fixed'>('percent'),[working,setWorking]=useState(false),[notice,setNotice]=useState('');
 const promos=(s.promotions??[]).filter(p=>p.branch===branch),edited=promos.find(p=>p.id===editing);
 const money=(v:number)=>new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB',{style:'currency',currency:s.settings.currency}).format(v/100);
 const used=new Map<string,{n:number;discount:number}>();for(const i of s.invoices??[]){const id=i.pricing?.promo?.id;if(!id||i.voided||i.branch!==branch)continue;const x=used.get(id)??{n:0,discount:0};x.n+=1;x.discount+=i.pricing!.discount;used.set(id,x);}
 const totalDiscount=[...used.values()].reduce((n,x)=>n+x.discount,0);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(working||busy)return;const f=new FormData(e.currentTarget);setNotice('');setWorking(true);try{const k=f.get('kind')==='fixed'?'fixed':'percent';const max=String(f.get('maxUses')??'').trim();const ok=await mutate({type:'promotion.save',id:edited?.id,name:f.get('name'),code:f.get('code'),kind:k,value:k==='fixed'?Math.round(Number(f.get('value'))*100):Number(f.get('value')),from:f.get('from'),to:f.get('to'),maxUses:max?Number(max):null,appliesTo:f.get('appliesTo')});if(ok){setEditing(null);setKind('percent');setNotice(t('اتحفظ العرض.','Promotion saved.'));}else setNotice(t('ما اتحفظش. اتأكد إن الكود مش مكرر والتواريخ صح وحد الاستخدام مش أقل من المستخدم.','Not saved. Check the code is unique, the dates are valid and the limit is not below current use.'));}finally{setWorking(false);}}
 return <section className="card"><h2>{t('العروض والخصومات','Promotions & discounts')}</h2>
 <p className="small">{t('كل عرض له كود وتاريخ بداية ونهاية وحد استخدام. بيتطبق عند الاشتراك أو التجديد ويظهر على الفاتورة. لا يجتمع مع الخصم اليدوي.','Each promotion has a code, start and end dates and a usage limit. It is applied when subscribing or renewing and shown on the invoice. It cannot be combined with a manual discount.')}</p>
 {notice&&<p className="operation-notice" role="status">{notice}</p>}
 <form key={editing??'new-promotion'} onSubmit={e=>void submit(e)}>
  <label>{t('اسم العرض','Promotion name')}<input name="name" defaultValue={edited?.name} required maxLength={150}/></label>
  <div className="form-row"><label>{t('الكود','Code')}<input name="code" defaultValue={edited?.code} required maxLength={40} dir="ltr"/></label>
  <label>{t('نوع الخصم','Discount type')}<select name="kind" value={kind} onChange={e=>setKind(e.target.value==='fixed'?'fixed':'percent')}><option value="percent">{t('نسبة مئوية','Percentage')}</option><option value="fixed">{t('مبلغ ثابت','Fixed amount')}</option></select></label>
  <label>{t('القيمة','Value')}<input name="value" type="number" step="0.01" min="0.01" max={kind==='percent'?100:undefined} defaultValue={edited?(edited.kind==='fixed'?edited.value/100:edited.value):undefined} required/></label></div>
  <div className="form-row"><label>{t('من','From')}<DateField ar={ar} name="from" defaultValue={edited?.from??today} required/></label>
  <label>{t('إلى','To')}<DateField ar={ar} name="to" defaultValue={edited?.to} required/></label>
  <label>{t('حد الاستخدام — فارغ = مفتوح','Usage limit — empty = unlimited')}<input name="maxUses" type="number" min={1} defaultValue={edited?.maxUses??''}/></label></div>
  <label>{t('يُطبَّق على','Applies to')}<select name="appliesTo" defaultValue={edited?.appliesTo??'both'}><option value="both">{t('الاشتراك الجديد والتجديد','New subscriptions and renewals')}</option><option value="sale">{t('الاشتراك الجديد فقط','New subscriptions only')}</option><option value="renewal">{t('التجديد فقط','Renewals only')}</option></select></label>
  <button className="button primary" disabled={busy||working}>{t('حفظ العرض','Save promotion')}</button>
  {editing&&<button type="button" className="button secondary" onClick={()=>{setEditing(null);setKind('percent');}}>{t('عرض جديد','New promotion')}</button>}
 </form>
 <h3>{t('العروض وتقرير الاستخدام','Promotions and usage report')}</h3>
 {!promos.length&&<p className="muted small">{t('لا توجد عروض بعد.','No promotions yet.')}</p>}
 {promos.map(p=>{const u=used.get(p.id);return <div className="preference-row" key={p.id}><b>{p.name} <small dir="ltr">{p.code}</small></b><span className="small">{p.kind==='percent'?`${p.value}%`:money(p.value)} · {p.from} → {p.to} · {t('استُخدم','Used')} {p.uses}{p.maxUses===null?'':` / ${p.maxUses}`} · {t('إجمالي الخصم','Total discount')} {money(u?.discount??0)} · {p.archived?t('متوقف','Archived'):promotionValid(p,today)?t('ساري','Active'):t('منتهي أو مكتمل','Ended or used up')}</span><button type="button" className="button secondary" disabled={busy||working} onClick={()=>{setEditing(p.id);setKind(p.kind);}}>{t('تعديل','Edit')}</button><ConfirmButton question={p.archived?t(`تفعيل ${p.name}؟`,`Restore ${p.name}?`):t(`إيقاف ${p.name}؟`,`Archive ${p.name}?`)} irreversible={!p.archived} confirmLabel={p.archived?t('تفعيل','Restore'):t('إيقاف','Archive')} className="button secondary" disabled={busy||working} onConfirm={()=>void mutate({type:'promotion.archive',id:p.id})}>{p.archived?t('تفعيل','Restore'):t('إيقاف','Archive')}</ConfirmButton></div>;})}
 {promos.length>0&&<p className="small"><b>{t('إجمالي الخصومات المطبقة:','Total discounts applied:')}</b> {money(totalDiscount)}</p>}
 </section>;
}
