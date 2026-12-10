'use client';
import {useState, type FormEvent} from 'react';
import {normalizePlatformBillingPhone} from './lib/platform-billing-phone';

export default function PlatformCardCheckout({tenantId,orderId,ar,savedPhone,amount,currency,busy,onSaved}:{
  tenantId:string;orderId:string;ar:boolean;savedPhone:string;amount:number;currency:string;busy:boolean;onSaved:(phone:string)=>void;
}) {
  const t=(arabic:string,english:string)=>ar?arabic:english;
  const [submitting,setSubmitting]=useState(false),[error,setError]=useState('');
  async function checkout(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy||submitting)return;
    const phone=normalizePlatformBillingPhone(new FormData(event.currentTarget).get('buyerPhone'));
    if(!phone){setError('invalidBillingPhone');return;}
    setError('');setSubmitting(true);
    try{
      const response=await fetch('/api/platform-checkout',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({tenantId,orderId,provider:'paymob',buyerPhone:phone}),
        signal:AbortSignal.timeout(20000),
      });
      const data=await response.json() as {ok?:boolean;checkoutUrl?:string;error?:string};
      if(!response.ok||!data.ok||!data.checkoutUrl){setError(data.error??'checkoutUnavailable');return;}
      const url=new URL(data.checkoutUrl);
      if(url.origin!=='https://accept.paymob.com'){setError('checkoutUnavailable');return;}
      onSaved(phone);
      window.location.assign(url.href);
    }catch{setError('checkoutUnavailable');}
    finally{setSubmitting(false);}
  }
  return <form aria-label={t('الدفع بالبطاقة','Card payment')} onSubmit={checkout}>
    <label>{t('رقم الموبايل المصري','Egyptian mobile number')}
      <input key={savedPhone} name="buyerPhone" type="tel" dir="ltr" autoComplete="tel" defaultValue={savedPhone} placeholder="01…" required maxLength={50} />
    </label>
    <p>{t('هنحفظ الرقم في حسابك للدفع المرة الجاية.','We’ll save this number to your account for next time.')}</p>
    {error&&<p role="alert">{error==='invalidBillingPhone'
      ?t('أدخل رقم موبايل مصري صحيح يبدأ بـ 01 أو ‎+20.','Enter a valid Egyptian mobile number starting with 01 or +20.')
      :error==='billingPhoneSaveFailed'
        ?t('تعذر حفظ الرقم. جرّب مرة أخرى.','Could not save the number. Try again.')
        :t('الدفع بالبطاقة غير متاح الآن. تقدر تستخدم التحويل بالأسفل.','Card payment is unavailable right now. You can use the transfer option below.')}</p>}
    <button type="submit" disabled={busy||submitting}>{t('الدفع بالبطاقة','Pay by card')} · <bdi>{(amount/100).toFixed(2)} {currency}</bdi></button>
  </form>;
}
