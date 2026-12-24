'use client';
import {useEffect,useState} from 'react';

type State={enabled:boolean;at:string|null;actor:string|null;lang:string;optedOut:boolean;sample:string};

// The member's own WhatsApp consent, on their own screen. Off unless they turn it
// on, the same switch turns it off, and the example shows the actual words the club
// would send before they agree to anything.
export default function MemberWhatsappCard({ar,readOnly}:{ar:boolean;readOnly:boolean}){
  const t=(a:string,b:string)=>ar?a:b;
  const [state,setState]=useState<State|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    // Switching tabs unmounted this card and aborted the read, which the browser logged as
    // net::ERR_ABORTED for /api/member-whatsapp (24 Dec review). The read is a small one: it is
    // allowed to finish, and its answer is dropped when the card is gone.
    let live=true;
    void (async()=>{
      try{
        const r=await fetch('/api/member-whatsapp',{cache:'no-store',signal:AbortSignal.timeout(15000)});
        if(!live)return;
        if(!r.ok)throw new Error();
        const data=await r.json() as State;
        if(live)setState(data);
      }catch{if(live)setError(t('تعذر تحميل إعدادات واتساب','Could not load WhatsApp settings'));}
    })();
    return()=>{live=false;};
  },[]);
  async function save(enabled:boolean,lang?:string){
    if(busy||readOnly)return;
    setBusy(true);setError('');
    try{
      const r=await fetch('/api/member-whatsapp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled,...(lang?{lang}:{})}),signal:AbortSignal.timeout(15000)});
      const body=await r.json() as {ok?:boolean;enabled?:boolean;error?:string};
      if(!r.ok||!body.ok)throw new Error(body.error??'');
      setState(s=>({...s!,enabled:body.enabled===true,lang:lang??s!.lang,at:new Date().toISOString(),actor:'member',optedOut:lang? s!.optedOut : s!.optedOut}));
    }catch{setError(t('لم يتم الحفظ، جرب تاني','Not saved, try again'));}
    finally{setBusy(false);}
  }
  if(!state)return null;
  return (
    <section className="card member-whatsapp-card">
      <h3>{t('رسائل واتساب','WhatsApp messages')}</h3>
      <p>{t('يقدر ناديك يبعتلك تذكير بتجديد الاشتراك ورسائل العضوية على واتساب. الرسائل بتتبعت على رقم الموبايل المسجل عند النادي.','Your club can send you a renewal reminder and membership messages on WhatsApp, to the mobile number the club has for you.')}</p>
      <p className="member-whatsapp-sample"><small>{t('مثال الرسالة','An example message')}</small><br/><span>{state.sample}</span></p>
      <label className="preference-row">
        <span>{t('موافق على رسائل واتساب','I agree to WhatsApp messages')}</span>
        <input type="checkbox" checked={state.enabled} disabled={busy||readOnly} onChange={e=>void save(e.target.checked)}/>
      </label>
      <label className="preference-row">
        <span>{t('لغة الرسائل','Message language')}</span>
        <select value={state.lang||''} disabled={busy||readOnly} onChange={e=>void save(state.enabled,e.target.value)}>
          <option value="">{t('حسب لغة الواجهة','Follow interface language')}</option>
          <option value="ar">العربية</option>
          <option value="en">English</option>
        </select>
      </label>
      <p className="member-whatsapp-note">{t('تقدر تلغي في أي وقت من نفس المكان، أو بالرد على رسالة النادي بكلمة إيقاف.','You can turn this off here at any time, or by replying to the club with the word stop.')}</p>
      {state.optedOut&&<p className="member-whatsapp-note" role="status">{t('رقمك مسجل إنه طلب إيقاف الرسائل بالرد على النادي.','Your number is recorded as having asked the club to stop messaging.')}</p>}
      {error&&<p role="alert">{error}</p>}
    </section>
  );
}
