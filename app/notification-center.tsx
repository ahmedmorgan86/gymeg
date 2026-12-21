"use client";
import {useEffect,useRef,useState} from 'react';
import {mergeRead,parseRead,panelView,type NoticeFilter} from './lib/notification-read-state';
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
 const [open,setOpen]=useState(false),[filter,setFilter]=useState('all'),[noPush,setNoPush]=useState(false);
 const [browser,setBrowser]=useState<{permission:'granted'|'denied'|'default'|'unsupported';subscribed:boolean}|null>(null),[registering,setRegistering]=useState(false),[registerMsg,setRegisterMsg]=useState('');
 const refreshBrowser=async()=>{try{setBrowser(await browserPushState());}catch{setBrowser(null);}};
 useEffect(()=>{if(!open)return;let live=true;browserPushState().then(state=>{if(live)setBrowser(state);}).catch(()=>{if(live)setBrowser(null);});return()=>{live=false;};},[open]);
 async function registerBrowser(){if(registering)return;setRegistering(true);setRegisterMsg('');try{const result=await requestNotificationPermission(branch);await refreshBrowser();if(result.pushUnavailable)setRegisterMsg(ar?'هذا المتصفح لا يوفر خدمة إشعارات دفع.':'This browser has no push service.');else if(!result.granted)setRegisterMsg(ar?'الإذن مرفوض لهذا الموقع. اسمح بالإشعارات من إعدادات الموقع في المتصفح.':'Permission is blocked for this site. Allow notifications in the browser site settings.');else if(!result.remote)setRegisterMsg(ar?'لم يكتمل التسجيل على السيرفر. جرّب مرة أخرى.':'The server did not accept the registration. Try again.');else setRegisterMsg(ar?'تم تسجيل هذا المتصفح.':'This browser is registered.');}catch{setRegisterMsg(ar?'تعذر التسجيل.':'Could not register.');}finally{setRegistering(false);}};
 
 const [saved,setSaved]=usePreference<string>('gymos.notifications.read.'+scope,'[]');
 const [serverRead,setServerRead]=useState<string[]>([]);
 useAutoPushRegistration(branch,undefined,true,r=>{if(r.pushUnavailable)setNoPush(true);});
 const read=[...new Set([...parseRead(saved),...serverRead])];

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
   // The id names the underlying event - this member, this rule, this evidence - not the
   // day the pulse was raised. With the day in it, every notice came back unread at
   // midnight and the badge showed the same number every morning.
   id:'pulse:'+p.member+':'+p.rule+':'+p.evidence,
   text:ar?({gap:'انقطاع حضور يحتاج متابعة',renewal:'اشتراك يقترب من الانتهاء',expired:'اشتراك انتهت صلاحيته ويحتاج إلى مراجعة'}[p.rule]):({gap:'Attendance follow-up',renewal:'Membership renewal approaching',expired:'Expired membership review'}[p.rule]),
   pulse:true,
   isMessage:false,
   memberId:undefined
  }))
 ];

 const view=panelView(notices,read,filter as NoticeFilter);
 const unread=view.total;
 // The phone top bar holds seven 44px targets and no more, so below 430px the bell is not
 // drawn there: the account menu opens this panel and the avatar carries the count. The
 // panel, its filters and its read state are unchanged.
 useEffect(()=>{
  const openIt=()=>setOpen(true);
  window.addEventListener('gymos:notifications-open',openIt);
  return()=>window.removeEventListener('gymos:notifications-open',openIt);
 },[]);
 useEffect(()=>{
  window.dispatchEvent(new window.CustomEvent('gymos:notifications-unread',{detail:unread}));
 },[unread]);
 const mark=(ids:string[])=>{
  if(!ids.length)return;
  const next=mergeRead(read,ids);
  setSaved(JSON.stringify(next));
  setServerRead(next);
  void fetch('/api/notifications/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({branch,ids})}).catch(()=>{});
 };
 // The read list lives on the server, per person per branch, so reading a notice here
 // clears the same notice on the owner's other devices. The local copy stays as the
 // offline cache and as the fast first paint.
 useEffect(()=>{
  let live=true;
  fetch('/api/notifications/read?branch='+encodeURIComponent(branch),{cache:'no-store'})
   .then(r=>r.ok?r.json():null)
   .then((d:unknown)=>{
    if(!live||!d||typeof d!=='object')return;
    const ids=(d as {ids?:unknown}).ids;
    if(Array.isArray(ids))setServerRead(ids.filter((v):v is string=>typeof v==='string'));
   })
   .catch(()=>{});
  return()=>{live=false;};
 },[branch]);
 // Opening the panel marks nothing. The badge counted 27 unread, the panel opened, and the badge read
 // 0 while every row still sat there unread - the count was reporting that the panel had been opened,
 // not that anything had been read. Reading is the two explicit actions the panel already offers:
 // «تحديد كمقروء» on a row and «قراءة الكل» in the header.

 const centerRef=useRef<HTMLDivElement|null>(null);
 useEffect(()=>{
  if(!open)return;
  const onPointer=(event:Event)=>{const root=centerRef.current;const target=event.target as Node|null;if(root&&target&&!root.contains(target))setOpen(false);};
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false);};
  document.addEventListener('pointerdown',onPointer,true);
  document.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('pointerdown',onPointer,true);document.removeEventListener('keydown',onKey);};
 },[open]);

 return <div className="notification-center" ref={centerRef}>
  <button
   className="icon-button notification"
   aria-expanded={open}
   aria-label={ar?`الإشعارات، ${unread} غير مقروءة`:`Notifications, ${unread} unread`}
    onClick={()=>setOpen(!open)}
  >
   <Bell size={19}/>
   {unread>0&&<span className="notification-count" data-count={unread}>{unread>99?'99+':unread}</span>}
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
   
   {browser&&<p className="form-note" role="status">{browser.permission==='unsupported'?(ar?'هذا المتصفح لا يدعم إشعارات الدفع.':'This browser does not support push notifications.'):browser.permission==='denied'?(ar?'التنبيهات متوقفة لهذا الموقع في المتصفح. اسمح بها من إعدادات الموقع ثم سجّل المتصفح من جديد.':'Notifications are blocked for this site in the browser. Allow them in site settings, then register this browser again.'):browser.subscribed?(ar?'هذا المتصفح مسجل لاستقبال تنبيهات الإدارة.':'This browser is registered for management alerts.'):browser.permission==='granted'?(ar?'المتصفح يسمح بالإشعارات لكنه غير مسجل بعد.':'The browser allows notifications but this browser is not registered yet.'):(ar?'لم يُطلب إذن الإشعارات على هذا المتصفح بعد.':'Notification permission has not been asked for on this browser yet.')}</p>}
   {browser&&!browser.subscribed&&browser.permission!=='unsupported'&&browser.permission!=='denied'&&<div className="form-note"><button type="button" className="button secondary" disabled={registering} onClick={()=>void registerBrowser()}>{ar?'سجّل هذا المتصفح':'Register this browser'}</button>{registerMsg&&<span role="status"> {registerMsg}</span>}</div>}
   {registerMsg&&browser&&(browser.permission==='denied'||browser.subscribed)&&<p className="form-note" role="status">{registerMsg}</p>}
   {noPush&&<p className="form-note" role="note">{ar?'هذا الجهاز لا يدعم إشعارات الدفع والتطبيق مغلق. التنبيهات تعمل أثناء فتح التطبيق فقط.':'This device cannot receive push notifications while the app is closed. Alerts appear only while the app is open.'}</p>}
   <div className="notification-list">
    {view.groups.map(group=><div className="notification-group" key={group.key} data-group={group.key} data-count={group.count}>
     <h3 className="notification-group-head">{group.key==='messages'?(ar?'رسائل الأعضاء':'Member messages'):(ar?'إشعارات المتابعة والأخطاء':'Follow-ups and errors')} <span className="notification-group-count" data-count={group.count}>{group.count}</span></h3>
     {group.rows.length===0&&<p className="form-note">{ar?'لا شيء هنا.':'Nothing here.'}</p>}
     {group.rows.map(n=><article className={read.includes(n.id)?'notice read':'notice'} key={n.id}>
     <b>{n.text}</b>
     <div>
      <button className="text-button" onClick={()=>mark([n.id])} disabled={read.includes(n.id)}>{ar?'تحديد كمقروء':'Mark read'}</button>
      {n.pulse&&<button className="text-button" onClick={()=>{mark([n.id]);setOpen(false);onOpenPulse();}}>{ar?'مراجعة Pulse':'Review Pulse'}</button>}
      {n.isMessage&&<button className="text-button" onClick={()=>{mark([n.id]);setOpen(false);onOpenCommunity?.(n.memberId);}}>{ar?'فتح المحادثة والرد':'Open chat & reply'}</button>}
     </div>
    </article>)}
    </div>)}
   </div>
  </section>}
 </div>;
}
