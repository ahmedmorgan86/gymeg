"use client";
import {useState} from 'react';
import {Bell,X} from 'lucide-react';
import {usePreference} from './use-preference';
import {useAutoPushRegistration} from './auto-push-registration';
import type {Pulse} from './lib/domain';
import {requestNotificationPermission,disablePushNotifications} from './lib/platform-alerts';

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
 const [open,setOpen]=useState(false),[filter,setFilter]=useState('all'),[permissionNotice,setPermissionNotice]=useState('');
 const [saved,setSaved]=usePreference<string>('gymos.notifications.read.'+scope,'[]');
 const [busy,setBusy]=useState(false);
 useAutoPushRegistration(branch);
 let read:string[]=[];try{const value:unknown=JSON.parse(saved);if(Array.isArray(value))read=value.filter((v):v is string=>typeof v==='string').slice(-500);}catch{}

 async function enableAlerts(){const result=await requestNotificationPermission(branch);setPermissionNotice(result.licenseBlocked?(ar?'إشعارات الخلفية تحتاج اشتراكًا نشطًا للنادي. فعّل الفترة التجريبية أو الاشتراك أولًا.':'Background push needs an active club subscription. Start the trial or subscription first.'):result.remote?(ar?'تم تفعيل Push لهذا الفرع؛ وصوله بالخلفية يعتمد على دعم الجهاز.':'Remote push is enabled for this branch; background delivery depends on device support.'):result.native?(result.granted?(ar?'إشعارات Android تعمل أثناء فتح التطبيق؛ Push بالخلفية يحتاج ربط Firebase.':'Android alerts work while the app runs; background push needs Firebase setup.'):ar?'اسمح بإشعارات Android ثم أعد التفعيل.':'Allow Android notifications, then enable again.'):result.pushUnavailable?(ar?'هذا الجهاز لا يدعم Push بالخلفية؛ التنبيهات تعمل أثناء فتح التطبيق.':'This device does not support background push; alerts work while the app is open.'):result.granted&&!result.configured?(ar?'الإذن محفوظ لكن إعداد Push بالخادم غير مكتمل؛ التنبيه يعمل أثناء فتح التطبيق فقط.':'Permission granted but server push is not configured; foreground alerts only.'):result.granted?(ar?'تعذر تسجيل هذا الفرع. تحقق من الاتصال ثم أعد المحاولة.':'Could not register this branch. Check the connection and retry.')+(result.reason?' \u2066['+result.reason.replace(/-/g,'\u2060-\u2060')+']\u2069':''):result.unsupported?(ar?'هذا المتصفح لا يدعم إشعارات الويب في الخلفية على هذا الجهاز.':'This browser does not support background web notifications on this device.'):result.prompted?(ar?'اختر السماح ثم أعد التفعيل.':'Allow notifications, then enable again.'):ar?'فعّل إشعارات GymEG من إعدادات الجهاز.':'Enable GymEG notifications in device settings.');}
 async function testAlerts(){
  if(busy)return;setBusy(true);
  try{
   const result=await requestNotificationPermission(branch);
   if(!result.granted||!result.remote){setPermissionNotice(!result.granted?(ar?'اسمح بإشعارات GymEG من إعدادات الجهاز ثم أعد المحاولة.':'Allow GymEG notifications in device settings, then retry.'):(ar?'لم يُسجَّل هذا الجهاز بعد، لذلك لا يمكن أن يصله إشعار تجريبي.':'This device is not registered yet, so no test notification can reach it.'));return;}
   const response=await fetch('/api/push-subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'test',branch}),signal:AbortSignal.timeout(15000)});
   const body=await response.json().catch(()=>({})) as {sent?:number;failed?:number;configured?:boolean};
   if(!response.ok){setPermissionNotice(response.status===503?(ar?'إعداد الإشعارات بالخادم غير مكتمل.':'Server notifications are not configured.'):(ar?'تعذر إرسال الإشعار التجريبي. أعد المحاولة.':'Could not send the test notification. Retry.'));return;}
   if(body.configured===false){setPermissionNotice(ar?'إعداد الإشعارات بالخادم غير مكتمل.':'Server notifications are not configured.');return;}
   const sent=Number(body.sent??0);
   setPermissionNotice(sent>0?(ar?`تم إرسال إشعار تجريبي إلى ${sent} جهاز. إن لم يظهر، راجع إعدادات إشعارات النظام لهذا التطبيق.`:`Test notification sent to ${sent} device(s). If nothing appeared, check the system notification settings for this app.`):(ar?'لم يصل الإشعار إلى أي جهاز مسجل — سجّل هذا الجهاز من زر تفعيل تنبيهات الرسائل أولًا.':'The test reached no registered device — register this device with Enable message alerts first.'));
  }catch{setPermissionNotice(ar?'تعذر إرسال الإشعار التجريبي. أعد المحاولة.':'Could not send the test notification. Retry.');}finally{setBusy(false);}
 }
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

 const unread=notices.filter(n=>!read.includes(n.id)).length;
 const mark=(ids:string[])=>setSaved(JSON.stringify([...new Set([...read,...ids])].slice(-500)));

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
    <button className="text-button" onClick={()=>void enableAlerts()}>{ar?'تفعيل تنبيهات الرسائل':'Enable message alerts'}</button><button className="text-button" onClick={()=>void disablePushNotifications(branch).then(ok=>setPermissionNotice(ok?(ar?'تم إيقاف تنبيهات هذا الحساب على هذا المتصفح.':'Alerts were disabled for this account on this browser.'):(ar?'تعذر إيقاف التنبيهات الآن.':'Could not disable alerts right now.')))}>{ar?'إيقاف التنبيهات':'Disable alerts'}</button><button className="text-button" disabled={busy} onClick={()=>void testAlerts()}>{ar?'إرسال إشعار تجريبي':'Send test notification'}</button>
   </div>
   {permissionNotice&&<p role="status" className="form-note">{permissionNotice}</p>}
   <p className="form-note">{ar?'قراءة الإشعار لا توافق على أي إجراء. الأخطاء محفوظة خلال الجلسة فقط؛ حالة القراءة على هذا الجهاز.':'Reading never approves an action. Errors last for this session; read status is stored on this device.'}</p>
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
