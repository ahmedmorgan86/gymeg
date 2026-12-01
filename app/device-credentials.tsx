'use client';
import {useState} from 'react';
type Creds={club:string;device:string;secret:string;pushPath:string;enabled:boolean;bridgeEnabled:boolean};
/** Connection details for a registered device. Derived on the server on demand; only owners and managers of the branch can load them. */
export default function DeviceCredentials({device,ar}:{device:string;ar:boolean}){
 const t=(a:string,e:string)=>ar?a:e;const [c,setC]=useState<Creds|null>(null);const [err,setErr]=useState('');
 async function load(){setErr('');try{const r=await fetch('/api/device-credentials?device='+encodeURIComponent(device),{cache:'no-store'});if(!r.ok)throw Error();setC(await r.json());}catch{setErr(t('تعذر تحميل بيانات الربط.','Could not load the connection details.'));}}
 const origin=typeof window==='undefined'?'':window.location.origin;
 return <details onToggle={e=>{if((e.target as HTMLDetailsElement).open&&!c)void load();}}><summary>{t('بيانات الربط','Connection details')}</summary>
  {err&&<p role="alert">{err}</p>}
  {c&&<div dir="ltr" style={{display:'grid',gap:6,fontSize:13}}>
   {!c.bridgeEnabled&&<p dir={ar?'rtl':'ltr'}>{t('استقبال الأجهزة غير مفعّل على الخادم بعد، فلن يقبل أي جهاز حتى يتم تفعيله.','Device intake is not switched on at the server yet, so no device is accepted until it is.')}</p>}
   {!c.enabled&&<p dir={ar?'rtl':'ltr'}>{t('الجهاز معطّل: فعّله أولًا.','This device is disabled: enable it first.')}</p>}
   <b>ZKTeco ADMS (push)</b><code style={{wordBreak:'break-all'}}>{origin+c.pushPath}</code>
   <b>Signed webhook: POST {origin}/api/device-events</b>
   <code>x-gymos-club: {c.club}</code><code>x-gymos-device: {c.device}</code>
   <code style={{wordBreak:'break-all'}}>secret: {c.secret}</code>
   <code>x-gymos-timestamp: unix seconds · x-gymos-signature: hex {'HMAC-SHA256(secret, timestamp + "." + body)'}</code>
   <span dir={ar?'rtl':'ltr'}>{t('هذه بيانات سرّية: لا تشاركها إلا مع من يضبط الجهاز.','These are secret: share them only with whoever sets up the device.')}</span>
  </div>}
 </details>;
}
