'use client';
import {useEffect,useState} from 'react';
import {displayDateTime} from './lib/display-date'

type Send={status:string;updated_at:string};
const reasons:Record<string,[string,string]>={
 consent:['العضو مش موافق على رسائل واتساب.','This member has WhatsApp messages turned off.'],
 optedOut:['العضو طلب إيقاف رسائل واتساب.','This member opted out of WhatsApp messages.'],
 noPhone:['رقم موبايل العضو مش صالح للإرسال. صحّحه من ملف العضو (أي صيغة مقبولة) وجرّب تاني.','This member number cannot be used for sending. Fix it in the member file (any format works) and try again.'],
 noConnection:['واتساب النادي مش متصل. اربطه من رسائل النادي.','The club WhatsApp is not connected. Connect it under club messages.'],
 plan:['الباقة الحالية للنادي ما فيهاش واتساب التلقائي.','The current club plan does not include WhatsApp automation.'],
 license:['الاشتراك مش نشط، فالإرسال مقفول. افتح الأندية والتراخيص للتفعيل أو التجديد.','The subscription is not active, so sending is blocked. Open Clubs & licenses to activate or renew.'],
 licenseReadOnly:['الاشتراك مش نشط، فالإرسال مقفول. افتح الأندية والتراخيص للتفعيل أو التجديد.','The subscription is not active, so sending is blocked. Open Clubs & licenses to activate or renew.'],
 supportReadOnly:['جلسة دعم للقراءة فقط؛ لا يمكن إرسال رسائل.','Read-only support session; messages cannot be sent.'],
 voided:['الفاتورة ملغاة.','The invoice is voided.'],
 tooSoon:['اتبعتت من أقل من دقيقة. استنى شوية قبل إعادة الإرسال.','Sent less than a minute ago. Wait a moment before resending.'],
 memberNotEligible:['العضو مؤرشف أو تجريبي.','The member is archived or a demo member.'],
};
const statusText:Record<string,[string,string]>={
 pending:['في الانتظار','Queued'],sending:['جاري الإرسال','Sending'],sent:['اتبعتت','Sent'],failed:['فشل الإرسال','Failed'],unknown:['غير مؤكد','Unconfirmed'],cancelled:['اتلغت','Cancelled'],
};
/** Send the invoice to the member over the club's WhatsApp, and resend it. The server enforces consent. */
export default function InvoiceSend({branch,invoice,voided,ar,owner}:{branch:string;invoice:string;voided:boolean;ar:boolean;owner:string}){
 const t=(a:string,e:string)=>ar?a:e,[sends,setSends]=useState<Send[]|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState('');
 const [tick,setTick]=useState(0),reload=()=>setTick(n=>n+1);
 useEffect(()=>{
  let live=true;
  fetch('/api/invoices/send?branch='+encodeURIComponent(branch)+'&invoice='+encodeURIComponent(invoice),{cache:'no-store',headers:{'X-GymOS-Tenant':owner}}).then(r=>r.ok?r.json():{sends:[]}).catch(()=>({sends:[]})).then(j=>{if(live)setSends(j.sends??[]);});
  return()=>{live=false;};
 },[branch,invoice,owner,tick]);
 useEffect(()=>{if(!sends?.some(s=>s.status==='pending'||s.status==='sending'))return;const id=setTimeout(reload,4000);return()=>clearTimeout(id);},[sends]);
 async function send(){
  if(busy)return;setBusy(true);setNote('');
  try{
   const r=await fetch('/api/invoices/send',{method:'POST',headers:{'content-type':'application/json','X-GymOS-Tenant':owner},body:JSON.stringify({branch,invoice,lang:ar?'ar':'en'})});
   const j=await r.json().catch(()=>({}));
   if(r.ok)setNote(t('اتحطت في طابور واتساب. هتوصل للعضو خلال لحظات.','Queued on WhatsApp. It reaches the member in a moment.'));
   else{const m=reasons[String(j.error)];setNote(m?m[ar?0:1]:t('ما اتبعتش. حاول تاني.','Not sent. Try again.'));}
   reload();
  }finally{setBusy(false);}
 }
 const last=sends?.[0];
 return <div className="invoice-send" style={{display:'grid',gap:6,margin:'8px 0'}}>
  <button type="button" className="button secondary" disabled={busy||voided} onClick={()=>void send()}>{busy?t('جاري الإرسال…','Sending…'):last?t('إعادة إرسال الفاتورة بواتساب','Resend invoice on WhatsApp'):t('إرسال الفاتورة للعضو بواتساب','Send invoice to member on WhatsApp')}</button>
  {last&&<small>{t('آخر إرسال: ','Last send: ')}{(statusText[last.status]??[last.status,last.status])[ar?0:1]} · {displayDateTime(last.updated_at,ar)}</small>}
  {note&&<small role="status">{note}</small>}
 </div>;
}
