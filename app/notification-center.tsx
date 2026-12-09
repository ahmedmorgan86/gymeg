"use client";
import {useEffect,useRef,useState} from 'react';
import {mergeRead,parseRead,seenIds,unreadCount} from './lib/notification-read-state';
import {Bell,X} from 'lucide-react';
import {usePreference} from './use-preference';
import {useAutoPushRegistration} from './auto-push-registration';
import {browserPushState,requestNotificationPermission} from './lib/platform-alerts';
import type {Pulse} from './lib/domain';

export type OperationNotice={id:string;text:string;scope:string};
export type MemberMessageNotice={id:string;memberId:string;memberName:string;text:string;at:string;branch:string};

export default function NotificationCenter({
  scope,
  branch,
  ar,
  proposals,
  errors,
  memberMessages,
  onOpenPulse,
  onOpenCommunity
}:{
  scope:string;
  branch:string;
  ar:boolean;
  proposals:Pulse[];
  errors:OperationNotice[];
  memberMessages?:MemberMessageNotice[];
  onOpenPulse:()=>void;
  onOpenCommunity?:(memberId?:string)=>void;
}){
 const [open,setOpen]=useState(false),[filter,setFilter]=useState('all'),[noPush,setNoPush]=useState(false),[testMsg,setTestMsg]=useState(''),[testing,setTesting]=useState(false);
 const [browser,setBrowser]=useState<{permission:'granted'|'denied'|'default'|'unsupported';subscribed:boolean}|null>(null),[registering,setRegistering]=useState(false),[registerMsg,setRegisterMsg]=useState('');
 const refreshBrowser=async()=>{try{setBrowser(await browserPushState());}catch{setBrowser(null);}};
 useEffect(()=>{if(!open)return;let live=true;browserPushState().then(state=>{if(live)setBrowser(state);}).catch(()=>{if(live)setBrowser(null);});return()=>{live=false;};},[open]);
 async function registerBrowser(){if(registering)return;setRegistering(true);setRegisterMsg('');try{const result=await requestNotificationPermission(branch);await refreshBrowser();if(result.pushUnavailable)setRegisterMsg(ar?'هذا المتصفح لا يوفر خدمة إشعارات دفع.':'This browser has no push service.');else if(!result.granted)setRegisterMsg(ar?'الإذن مرفوض لهذا الموقع. اسمح بالإشعارات من إعدادات الموقع في المتصفح.':'Permission is blocked for this site. Allow notifications in the browser site settings.');else if(!result.remote)setRegisterMsg(ar?'لم يكتمل التسجيل على السيرفر. جرّب مرة أخرى.':'The server did not accept the registration. Try again.');else setRegisterMsg(ar?'تم تسجيل هذا المتصفح.':'This browser is registered.');}catch{setRegisterMsg(ar?'تعذر التسجيل.':'Could not register.');}finally{setRegistering(false);}};
 async function sendTest(){if(testing)return;setTesting(true);setTestMsg('');try{const r=await fetch('/api/push-subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'test',branch,app:'clubs'})});const d=await r.json().catch(()=>({})) as {configured?:boolean;sent?:number;failed?:number;error?:string};if(!r.ok)setTestMsg(ar?'تعذر إرسال الإشعار التجريبي.':'Could not send the test notification.');else if(d.configured===false)setTestMsg(ar?'الإشعارات غير مفعلة على السيرفر.':'Notifications are not configured on the server.');else if(!d.sent)setTestMsg(ar?`ما اتبعتش لأي جهاز${d.failed?` (فشل ${d.failed})`:' (مفيش جهاز مسجل)'}.`:`Not sent to any device${d.failed?` (${d.failed} failed)`:' (no registered device)'}.`);else setTestMsg(ar?`اتبعت لعدد ${d.sent} جهاز${d.failed?` وفشل ${d.failed}`:''}. أغلق التطبيق وتأكد إنه وصل.`:`Sent to ${d.sent} device(s)${d.failed?`, ${d.failed} failed`:''}. Close the app and check it arrived.`);}catch{setTestMsg(ar?'تعذر الاتصال.':'Connection failed.');}finally{setTesting(false);}}
 const [saved,setSaved]=usePreference<string>('gymos.notifications.read.'+scope,'[]');
 useAutoPushRegistration(branch,undefined,true,r=>{if(r.pushUnavailable)setNoPush(true);});
 const read=parseRead(saved);

 const msgItems=(memberMessages??[]).map(m=>({
  id:'msg:'+m.id,
  memberId:m.memberId,
  text:ar?`رسالة من ${m.memberName}: ${m.text.slice(0,60)}${m.text.length>60?'…':''}`:`Message from ${m.memberName}: ${m.text.slice(0,60)}${m.text.length>60?'…':''}`,
  pulse:false,
  isMessage:true
 }));

 const notices=[
  ...msgItems,
  ...errors.filter(e=>e.scope===scope).map(e=>({id:e.id,text:e.text,pulse:false,isMessage:false,memberId:undefined})),
  ...proposals.map(p=>({
   id:'pulse:'+p.id+':'+p.asOf+':'+p.evidence,
   text:ar?({gap:'انقطاع حضور يحتاج متابعة',renewal:'اشتراك يقترب من الانتهاء',expired:'اشتراك انتهت صلاحيته ويحتاج إلى مراجعة'}[p.rule]):({gap:'Attendance follow-up',renewal:'Membership renewal approaching',expired:'Expired membership review'}[p.rule]),
   pulse:true,
   isMessage:false,
   memberId:undefined
  }))
 ];

 const unread=unreadCount(notices,read);
 const mark=(ids:string[])=>setSaved(JSON.stringify(mergeRead(read,ids)));
 // Reading is what clears the badge: whatever was on screen while the panel was open is
 // marked read when it closes. Before, only the explicit buttons wrote anything, so the
 // count looked stuck at the same number after the owner had read every row.
 const noticesRef=useRef(notices);
 const markSeenRef=useRef(mark);
 useEffect(()=>{noticesRef.current=notices;markSeenRef.current=mark;});
 const seenRef=useRef<string[]>([]);
 useEffect(()=>{
  if(open){seenRef.current=seenIds(noticesRef.current);return;}
  if(seenRef.current.length){markSeenRef.current(seenRef.current);seenRef.current=[];}
 },[open]);

 return <div className="notification-center">
  <button
   className="icon-button notification"
   aria-expanded={open}
   aria-label={ar?`الإشعارات، ${unread} غير مقروءة`:`Notifications, ${unread} unread`}
    onClick={()=>setOpen(!open)}
  >
   <Bell size={19}/>
   {unread>0&&<span className="notification-count">{unread>99?'99+':unread}</span>}
  </button>
  {open&&<section className="notification-panel card" aria-label={ar?'مركز الإشعارات':'Notification center'}>
   <div className="section-head">
    <h2>{ar?'الإشعارات':'Notifications'}</h2>
    <button className="icon-button" aria-label={ar?'إغلاق الإشعارات':'Close notifications'} onClick={()=>setOpen(false)}><X size={18}/></button>
   </div>
   <div className="notification-actions">
    <select aria-label={ar?'تصفية الإشعارات':'Filter notifications'} value={filter} onChange={e=>setFilter(e.target.value)}>
     <option value="all">{ar?'الكل':'All'}</option>
     <option value="unread">{ar?'غير مقروء':'Unread'}</option>
     <option value="messages">{ar?'رسائل الأعضاء':'Member messages'}</option>
     <option value="errors">{ar?'أخطاء العمليات':'Operation errors'}</option>
    </select>
    <button className="text-button" onClick={()=>mark(notices.map(n=>n.id))}>{ar?'قراءة الكل':'Mark all read'}</button>

   </div>
   <p className="form-note">{ar?'قراءة الإشعار لا توافق على أي إجراء. الأخطاء محفوظة خلال الجلسة فقط؛ حالة القراءة على هذا الجهاز.':'Reading never approves an action. Errors last for this session; read status is stored on this device.'}</p>
   <div className="form-note"><button type="button" className="button secondary" disabled={testing} onClick={()=>void sendTest()}>{ar?'إشعار تجريبي':'Send a test notification'}</button>{testMsg&&<span role="status"> {testMsg}</span>}</div>
   {browser&&<p className="form-note" role="status">{browser.permission==='unsupported'?(ar?'هذا المتصفح لا يدعم إشعارات الدفع.':'This browser does not support push notifications.'):browser.permission==='denied'?(ar?'التنبيهات متوقفة لهذا الموقع في المتصفح. اسمح بها من إعدادات الموقع ثم سجّل المتصفح من جديد.':'Notifications are blocked for this site in the browser. Allow them in site settings, then register this browser again.'):browser.subscribed?(ar?'هذا المتصفح مسجل لاستقبال تنبيهات الإدارة.':'This browser is registered for management alerts.'):browser.permission==='granted'?(ar?'المتصفح يسمح بالإشعارات لكنه غير مسجل بعد.':'The browser allows notifications but this browser is not registered yet.'):(ar?'لم يُطلب إذن الإشعارات على هذا المتصفح بعد.':'Notification permission has not been asked for on this browser yet.')}</p>}
   {browser&&!browser.subscribed&&browser.permission!=='unsupported'&&browser.permission!=='denied'&&<div className="form-note"><button type="button" className="button secondary" disabled={registering} onClick={()=>void registerBrowser()}>{ar?'سجّل هذا المتصفح':'Register this browser'}</button>{registerMsg&&<span role="status"> {registerMsg}</span>}</div>}
   {registerMsg&&browser&&(browser.permission==='denied'||browser.subscribed)&&<p className="form-note" role="status">{registerMsg}</p>}
   {noPush&&<p className="form-note" role="note">{ar?'هذا الجهاز لا يدعم إشعارات الدفع والتطبيق مغلق. التنبيهات تعمل أثناء فتح التطبيق فقط.':'This device cannot receive push notifications while the app is closed. Alerts appear only while the app is open.'}</p>}
   <div className="notification-list">
    {notices.filter(n=>(filter!=='unread'||!read.includes(n.id))&&(filter!=='errors'||(!n.pulse&&!n.isMessage))&&(filter!=='messages'||n.isMessage)).map(n=><article className={read.includes(n.id)?'notice read':'notice'} key={n.id}>
     <b>{n.text}</b>
     <div>
      <button className="text-button" onClick={()=>mark([n.id])} disabled={read.includes(n.id)}>{ar?'تحديد كمقروء':'Mark read'}</button>
      {n.pulse&&<button className="text-button" onClick={()=>{mark([n.id]);setOpen(false);onOpenPulse();}}>{ar?'مراجعة Pulse':'Review Pulse'}</button>}
      {n.isMessage&&<button className="text-button" onClick={()=>{mark([n.id]);setOpen(false);onOpenCommunity?.(n.memberId);}}>{ar?'فتح المحادثة والرد':'Open chat & reply'}</button>}
     </div>
    </article>)}
    {!notices.some(n=>(filter!=='unread'||!read.includes(n.id))&&(filter!=='errors'||(!n.pulse&&!n.isMessage))&&(filter!=='messages'||n.isMessage))&&<p>{ar?'لا توجد إشعارات هنا.':'No notifications here.'}</p>}
   </div>
  </section>}
 </div>;
}
