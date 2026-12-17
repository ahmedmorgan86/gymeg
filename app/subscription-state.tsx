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
import {daysLeft,SUBSCRIPTION_WARNING_DAYS,type ClosedCode,type License} from './lib/licensing';
import {isLockCode,subscriptionLockCopy,unsavedWorkNote} from './lib/subscription-copy';
export {isLockCode};
import {displayDate} from './lib/display-date';

type NoticeProps={license:License|null|undefined;ar:boolean;timezone?:string};

export function SubscriptionDaysNotice({license,ar,timezone}:NoticeProps){
 const left=daysLeft(license);
 if(left===null)return null;
 const soon=left<=SUBSCRIPTION_WARNING_DAYS;
 const date=license?.ends_at?displayDate(license.ends_at):'';
 const days=left===0
  ?(ar?'اشتراك ناديك ينتهي اليوم.':'Your club subscription ends today.')
  :left===1
   ?(ar?'باقي يوم واحد على انتهاء اشتراك ناديك.':'1 day left on your club subscription.')
   :(ar?`باقي ${left} يوم على انتهاء اشتراك ناديك.`:`${left} days left on your club subscription.`);
 return <p className={'operation-notice subscription-notice'+(soon?' is-warning':'')} role="status" dir={ar?'rtl':'ltr'}>
  {license?.mode==='trial'?(ar?'تجربة مجانية — ':'Free trial — '):''}
  {days}{date?<> ({ar?'حتى ':'until '}<bdi dir="ltr">{date}</bdi>)</>:null}{' '}
  <Link href="/clubs">{ar?'التجديد والتفعيل':'Renew & activate'}</Link>
 </p>;
}

export function LockedScreen({code,ar,unsaved=false,onRetry}:{code:ClosedCode;ar:boolean;unsaved?:boolean;onRetry?:()=>void}){
 // No date: a closed answer arrives as a 403 that carries none, and the tab's cached copy is
 // exactly the stale date this screen used to print. The state and the way out are what it can
 // honestly say.
 const copy=subscriptionLockCopy(code,ar,'');
 return <main className="loading-page locked-page" dir={ar?'rtl':'ltr'}>
  <h1>{copy.title}</h1>
  <p>{copy.body}</p>
  {unsaved&&<p className="form-note" role="alert">{unsavedWorkNote(ar)}</p>}
  <p className="muted small">{ar?'طريقة الدفع وبيانات التواصل في صفحة الاشتراك.':'Payment details and the contact line are on the subscription page.'}</p>
  <a className="button primary" href="/clubs">{copy.cta}</a>
  <button className="button secondary" type="button" onClick={onRetry??(()=>{location.reload();})}>{ar?'تحقق من جديد':'Check again'}</button>
  <p className="muted small">{ar?'مفيش أي بيانات اتمسحت. القفل على الدخول بس.':'Nothing was deleted. The lock is on access, not on the record.'}</p>
  <Copyright/>
 </main>;
}
