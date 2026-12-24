"use client";
import {useRef,useState} from 'react';
import {PinField,PIN_LENGTH} from './pin-boxes';
import {refusalFrom,refusalText} from '../lib/refusal';
export default function MemberPinForm({ar,mandatory,onChanged}:{ar:boolean;mandatory:boolean;onChanged:()=>void}){
 // One field per number, six digits inside it: three fields, not eighteen boxes. Paste and password
 // managers work on a field, and the digits keep their reading order (dir="ltr" inside RTL).
 const form=useRef<HTMLFormElement|null>(null);
 // The caret walks the three fields by itself: a member typing a PIN on a phone must not have to
 // find the next box with a finger, and one who does thinks the screen stopped working
 // (24 December 2026: the handoff was lost when eighteen boxes became three fields).
 const currentField=useRef<HTMLInputElement|null>(null),newField=useRef<HTMLInputElement|null>(null),confirmField=useRef<HTMLInputElement|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[version,setVersion]=useState(0);
 const [currentPin,setCurrentPin]=useState(''),[newPin,setNewPin]=useState(''),[confirmPin,setConfirmPin]=useState('');
 const t=(a:string,e:string)=>ar?a:e;
 const ready=currentPin.length===PIN_LENGTH&&newPin.length===PIN_LENGTH&&confirmPin.length===PIN_LENGTH;
 return <form ref={form} method="post" className="card member-pin-form" onSubmit={async e=>{e.preventDefault();if(!ready){setError('');setMessage(t('اكتب 6 أرقام في كل حقل.','Fill all six digits in each field.'));return;}setBusy(true);setMessage('');setError('');try{const r=await fetch('/api/member-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPin,newPin,confirmPin}),signal:AbortSignal.timeout(20000)});if(!r.ok){const refusal=await refusalFrom(r);if(refusal){setError('');setMessage(refusalText(refusal,ar));return;}const rejected=r.status===429?t('محاولات كثيرة؛ انتظر 15 دقيقة.','Too many attempts; wait 15 minutes.'):t('راجع الرقم الحالي، واكتب رقمًا جديدًا مختلفًا من 6 أرقام وكرره بنفس الشكل. لا تستخدم رقمًا مشتركًا أو متوقعًا.','Check the current PIN and enter a different six-digit PIN twice. Do not use a shared or predictable PIN.');setError(rejected);setMessage('');return;}setCurrentPin('');setNewPin('');setConfirmPin('');setError('');setVersion(v=>v+1);setMessage(t('تم تغيير الرقم السري.','PIN changed.'));onChanged();}catch{setError('');setMessage(t('تعذر الاتصال. حاول مجددًا.','Connection failed. Retry.'));}finally{setBusy(false);}}}>
 <h2>{mandatory?t('غيّر الرقم السري أولًا','Change your PIN first'):t('تغيير الرقم السري','Change PIN')}</h2><p>{mandatory?t('يلزم تغيير الرقم قبل عرض البيانات. أدخل رقمك الحالي ثم اختر رقمًا جديدًا.','A PIN change is required before viewing records. Enter the current PIN, then choose a new one.'):t('تغيير الرقم السري يلغي جلسات الدخول القديمة على الأجهزة الأخرى.','Changing the PIN invalidates old sessions on other devices.')}</p>
 <PinField key={'current-'+version} focusRef={currentField} onComplete={()=>newField.current?.focus()} ar={ar} name="currentPin" label={t('الرقم السري الحالي','Current PIN')} autoComplete="current-password" disabled={busy} error={error} value={currentPin} onChange={value=>{setCurrentPin(value);if(value)setError('');}}/>
 <PinField key={'new-'+version} focusRef={newField} onComplete={()=>confirmField.current?.focus()} ar={ar} name="newPin" label={t('رقم سري جديد — 6 أرقام','New PIN — 6 digits')} autoComplete="new-password" disabled={busy} value={newPin} onChange={setNewPin}/>
 <PinField key={'confirm-'+version} focusRef={confirmField} ar={ar} name="confirmPin" label={t('تأكيد الرقم السري الجديد','Confirm new PIN')} autoComplete="new-password" disabled={busy} value={confirmPin} onChange={setConfirmPin}/>
 {message&&<p role="status">{message}</p>}<button className="button primary" disabled={busy}>{busy?t('جارٍ الحفظ…','Saving…'):t('حفظ الرقم السري','Save PIN')}</button>
 </form>;
}
