"use client";
// The club's own view of its subscription: how many days are left, and - when the
// subscription has ended or been suspended - the screen that replaces the workspace.
//
// The lock is decided by the server (app/lib/server-workspace.ts context()), and the
// client only renders the answer it was given. There is deliberately no cache path out
// of a closed answer: an unreachable server is an outage and may show the saved copy of
// the club, but a server that says "closed" ends the session here and now.
import Link from 'next/link';
import Copyright from './copyright';
import {daysLeft,graceDaysLeft,licenseState,SUBSCRIPTION_WARNING_DAYS,type ClosedCode,type License} from './lib/licensing';
import {isLockCode,subscriptionLockCopy,unsavedWorkNote} from './lib/subscription-copy';
import {downloadClubBackup} from './lib/backup-download';
import {useState} from 'react';
export {isLockCode};
import {displayDate} from './lib/display-date';
import {arabicCount,arabicForms} from './lib/arabic-count';

type NoticeProps={license:License|null|undefined;ar:boolean;timezone?:string};

export function SubscriptionDaysNotice({license,ar,timezone}:NoticeProps){
 // Grace is its own red, fixed banner: the term already ended, work still runs, and
 // the lock date is the grace end - saying "0 days left" here would hide both facts.
 const graceLeft=graceDaysLeft(license);
 if(license&&graceLeft!==null){
  const graceDate=licenseState(license).graceUntil?displayDate(licenseState(license).graceUntil!):'';
  return <p className="operation-notice subscription-notice is-danger" role="alert" dir={ar?'rtl':'ltr'}>
   {ar?`اشتراك ناديك خلص، وانت في فترة سماح — باقي ${arabicCount(graceLeft,arabicForms.day)} وشغلك شغال عادي. جدّد قبل ما الحساب يتقفل.`:`Your club subscription has ended and you are in the grace period — ${graceLeft} ${graceLeft===1?'day':'days'} left and everything still works. Renew before the account locks.`}
   {graceDate?<> ({ar?'القفل ':'locks '}<bdi dir="ltr">{graceDate}</bdi>)</>:null}{' '}
   <Link href="/clubs">{ar?'التجديد والتفعيل':'Renew & activate'}</Link>
  </p>;
 }
 const left=daysLeft(license);
 if(left===null)return null;
 const soon=left<=SUBSCRIPTION_WARNING_DAYS;
 // Three steps, not one number in the same bar: a week out the notice is information, three days
 // out it is a warning, and the last day is red. A single is-warning bar that only changed its
 // digit read the same on day 7 and day 1, so nobody had a reason to act on the last one.
 const level=left<=1?'danger':left<=3?'urgent':soon?'warning':'calm';
 const date=license?.ends_at?displayDate(license.ends_at):'';
 // The Arabic count agrees with the number: "باقي يوم واحد", "باقي يومين", "باقي 7 أيام",
 // "باقي 30 يومًا". A fixed singular read as "باقي 7 يوم" - wrong, and it was the line a club
 // saw most often in the week before its subscription ended.
 const days=left===0
  ?(ar?'اشتراك ناديك ينتهي اليوم.':'Your club subscription ends today.')
  :(ar?`باقي ${arabicCount(left,arabicForms.day)} على انتهاء اشتراك ناديك.`:`${left} ${left===1?'day':'days'} left on your club subscription.`);
 return <p className={'operation-notice subscription-notice'+(level==='calm'?'':' is-'+level)} role="status" dir={ar?'rtl':'ltr'}>
  {license?.cancelled_at?(ar?'التجديد ملغي — هيفضل شغال لحد نهاية الفترة وبعدين يتقفل من غير سماح. ':'Renewal cancelled — it stays on until the period ends, then locks with no grace. '):''}
  {license?.mode==='trial'?(ar?'تجربة مجانية — ':'Free trial — '):''}
  {days}{level==='urgent'&&<> {ar?'جدّد قبل ما يتقفل النادي.':'Renew before the club locks.'}</>}{level==='danger'&&<> {ar?'آخر يوم — الحساب هيتقفل بكرة.':'Last day — the account locks tomorrow.'}</>}{date?<> ({ar?'حتى ':'until '}<bdi dir="ltr">{date}</bdi>)</>:null}{' '}
  <Link href="/clubs">{ar?'التجديد والتفعيل':'Renew & activate'}</Link>
 </p>;
}

export function LockedScreen({code,ar,unsaved=false,owner,onRetry}:{code:ClosedCode;ar:boolean;unsaved?:boolean;owner?:string;onRetry?:()=>void}){
 // The record is not the thing being refused: a club that cannot get in can still take its data
 // out. The export runs here, on the screen a closed club actually sees, rather than only inside
 // a workspace it can no longer open.
 const [exporting,setExporting]=useState(false);
 const [exportNote,setExportNote]=useState('');
 // No date: a closed answer arrives as a 403 that carries none, and the tab's cached copy is
 // exactly the stale date this screen used to print. The state and the way out are what it can
 // honestly say.
 const copy=subscriptionLockCopy(code,ar,'');
 const t=(a:string,e:string)=>ar?a:e;
 async function exportData(){
  if(!owner||exporting)return;
  setExporting(true);setExportNote('');
  try{await downloadClubBackup(owner,text=>setExportNote(text));setExportNote(t('تم تنزيل نسخة كاملة من بياناتك.','A full copy of your data was downloaded.'));}
  catch(error){const code=error instanceof Error?error.message:'';setExportNote(code==='downloadTimeout'?t('التنزيل لم يكتمل في الوقت المتوقع. جرّب تاني، أو اسمح بالتنزيلات للموقع في المتصفح.','The download did not finish in time. Try again, or allow downloads for this site in the browser.'):t('تعذر تجهيز النسخة ('+(code||'unknown')+'). جرّب تاني.','The copy could not be prepared ('+(code||'unknown')+'). Try again.'));}
  finally{setExporting(false);}
 }
 return <main className="loading-page locked-page" dir={ar?'rtl':'ltr'}>
  <h1>{copy.title}</h1>
  <p>{copy.body}</p>
  {unsaved&&<p className="form-note" role="alert">{unsavedWorkNote(ar)}</p>}
  <p className="muted small">{ar?'طريقة الدفع وبيانات التواصل في صفحة الاشتراك.':'Payment details and the contact line are on the subscription page.'}</p>
  <a className="button primary" href="/clubs">{copy.cta}</a>
  {owner&&<button className="button secondary" type="button" disabled={exporting} onClick={()=>void exportData()}>{exporting?t('بنجهّز النسخة...','Preparing the copy...'):t('نزّل نسخة كاملة من بياناتك','Download a full copy of your data')}</button>}
  {exportNote&&<p className="form-note" role="status">{exportNote}</p>}
  <button className="button secondary" type="button" onClick={onRetry??(()=>{location.reload();})}>{ar?'تحقق من جديد':'Check again'}</button>
  <p className="muted small">{ar?'مفيش أي بيانات اتمسحت. القفل على الدخول بس، وبياناتك تقدر تنزّلها من هنا في أي وقت.':'Nothing was deleted. The lock is on access, not on the record, and your data can be downloaded from here at any time.'}</p>
  <Copyright/>
 </main>;
}
