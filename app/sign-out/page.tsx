'use client';
import {useState} from 'react';
import Link from 'next/link';
import {clearClubBrand} from '../use-club-brand';
import {authClient} from '../lib/auth-client';
import {usePreference} from '../use-preference';
import '../app-shell.css';

// Signing out is destructive: it ends the session everywhere this account is open.
// The page used to render both languages at once and showed no way back, so it now
// speaks the reader's language and offers an explicit cancel.
export default function Page(){
 const [lang]=usePreference<'ar'|'en'>('gymos.language','ar');
 const ar=lang==='ar';
 const t=(a:string,e:string)=>ar?a:e;
 const [error,setError]=useState(false),[busy,setBusy]=useState(false);
 async function confirm(){
  if(busy)return;
  setBusy(true);setError(false);
  try{
   await fetch('/api/commercial',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'support.stop'})});
   const result=await authClient.signOut();
   if(result.error)throw Error();
   clearClubBrand();
   location.assign(new URL('/sign-in',location.origin).href);
  }catch{setError(true);setBusy(false);}
 }
 return <main className="auth-shell" dir={ar?'rtl':'ltr'}><section className="auth-card signout-card">
  <h1>{t('تسجيل الخروج','Sign out')}</h1>
  <p>{t('سيتم إنهاء الجلسة على هذا الجهاز، وستحتاج لتسجيل الدخول من جديد لفتح أنديتك.','This ends the session on this device. You will need to sign in again to open your clubs.')}</p>
  {error&&<p role="alert" className="signout-error">{t('تعذر تسجيل الخروج. حاول مرة أخرى.','Sign out did not complete. Please try again.')}</p>}
  <div className="signout-actions">
   <button type="button" className="signout-confirm" onClick={confirm} disabled={busy}>{busy?t('جارٍ الخروج…','Signing out…'):t('تأكيد تسجيل الخروج','Confirm sign out')}</button>
   <Link href="/clubs" className="signout-cancel">{t('إلغاء والعودة','Cancel and go back')}</Link>
  </div>
 </section></main>;
}
