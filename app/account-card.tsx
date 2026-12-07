'use client';
import Link from 'next/link';

// The commercial shell (clubs, subscription, platform admin) had no account surface
// at all, so on a phone inside the management or support app there was no way out
// of the session. This card shows who is signed in and carries the sign-out row.
// Signing out goes through /sign-out so the revoke happens in one place.
export default function AccountCard({name,email,ar}:{name:string;email:string;ar:boolean}){
 const t=(a:string,e:string)=>ar?a:e;
 return <section className="commercial-card account-card">
  <h2>{t('الحساب','Account')}</h2>
  <dl className="account-facts">
   <div><dt>{t('الاسم','Name')}</dt><dd>{name||'—'}</dd></div>
   <div><dt>{t('البريد الإلكتروني','Email')}</dt><dd dir="ltr">{email||'—'}</dd></div>
  </dl>
  <p className="form-note">{t('تسجيل الخروج ينهي الجلسة على هذا الجهاز، وتحتاج لتسجيل الدخول من جديد لفتح أنديتك.','Signing out ends the session on this device. You will need to sign in again to open your clubs.')}</p>
  <Link href="/sign-out" className="account-signout-row">{t('تسجيل الخروج من الحساب','Sign out of this account')}</Link>
 </section>;
}
