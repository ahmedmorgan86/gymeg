'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {resizeAvatar} from './lib/resize-image';

// The account card shows who is signed in, their photo, and the way out. The photo
// comes from the Google account until the person uploads one of their own; removing
// the upload falls back to the Google picture, then to the initial.
export default function AccountCard({name,email,ar,photo=null,uploaded=false,onPhoto}:{
 name:string;
 email:string;
 ar:boolean;
 photo?:string|null;
 uploaded?:boolean;
 onPhoto?:(photo:string|null,uploaded:boolean)=>void;
}){
 const t=(a:string,e:string)=>ar?a:e;
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const input=useRef<HTMLInputElement|null>(null);
 async function send(method:'POST'|'DELETE',body?:unknown){
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/account/avatar',{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
   if(!response.ok){const data=await response.json().catch(()=>({}));setError(data.error==='tooLarge'?t('الصورة كبيرة. جرّب صورة أصغر.','That image is too large. Try a smaller one.'):t('تعذر حفظ الصورة. حاول مرة أخرى.','Could not save the photo. Please try again.'));return;}
   return true;
  }catch{setError(t('تعذر حفظ الصورة. حاول مرة أخرى.','Could not save the photo. Please try again.'));return false;}
  finally{setBusy(false);}
 }
 async function choose(file:File|null){
  if(!file)return;
  try{
   const dataUrl=await resizeAvatar(file);
   if(await send('POST',{dataUrl}))onPhoto?.(dataUrl,true);
  }catch{setError(t('تعذر تجهيز الصورة. جرّب صورة أخرى.','Could not prepare that image. Try another one.'));}
  finally{if(input.current)input.current.value='';}
 }
 async function remove(){
  if(await send('DELETE'))onPhoto?.(null,false);
 }
 return <section className="commercial-card account-card">
  <h2>{t('الحساب','Account')}</h2>
  <div className="account-photo-row">
   <span className="account-photo">{photo?<>{/* eslint-disable-next-line @next/next/no-img-element -- a data URL has nothing to optimise */}<img src={photo} alt=""/></>:<span>{((name||email||'?').trim()[0]||'?').toUpperCase()}</span>}</span>
   <div className="account-photo-actions">
    <button type="button" className="account-photo-button" disabled={busy} onClick={()=>input.current?.click()}>{busy?t('جارٍ الحفظ…','Saving…'):t('تغيير الصورة','Change photo')}</button>
    {uploaded&&<button type="button" className="account-photo-remove" disabled={busy} onClick={remove}>{t('إزالة الصورة','Remove photo')}</button>}
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>void choose(event.target.files?.[0]??null)}/>
   </div>
  </div>
  {error&&<p role="alert" className="signout-error">{error}</p>}
  <dl className="account-facts">
   <div><dt>{t('الاسم','Name')}</dt><dd>{name||'—'}</dd></div>
   <div><dt>{t('البريد الإلكتروني','Email')}</dt><dd dir="ltr">{email||'—'}</dd></div>
  </dl>
  <p className="form-note">{t('تسجيل الخروج ينهي الجلسة على هذا الجهاز، وتحتاج لتسجيل الدخول من جديد لفتح أنديتك.','Signing out ends the session on this device. You will need to sign in again to open your clubs.')}</p>
  <Link href="/sign-out" className="account-signout-row">{t('تسجيل الخروج من الحساب','Sign out of this account')}</Link>
 </section>;
}
