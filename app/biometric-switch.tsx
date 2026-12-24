"use client";
import {useCallback,useEffect,useState} from 'react';
import {isGymegShell} from './lib/biometric-ua';

type BridgeState={state?:string;ready?:boolean;enrolled?:boolean};
type Device={deviceId:string;client:string;label:string;createdAt:string;lastUsedAt:string|null;expiresAt:string};

/**
 * The fingerprint row in the staff account menu: the on/off switch plus the list
 * of enrolled devices, so a lost or replaced phone can be revoked on its own.
 *
 * Both staff shells answer /__gymeg/biometric; in a browser the path is a 404 and
 * the row never renders. Turning it on runs the same enrolment the sign-in screen
 * uses, so the switch and the button can never disagree about what is enrolled.
 */
export default function BiometricSwitch({ar}:{ar:boolean}){
 const t=(a:string,e:string)=>ar?a:e;
 const [state,setState]=useState<string|null>(null);
 const [devices,setDevices]=useState<Device[]|null>(null);
 const [busy,setBusy]=useState(false);
 const [note,setNote]=useState('');

 const loadDevices=useCallback(()=>{
  void fetch('/api/staff-device',{cache:'no-store'}).then(r=>r.ok?r.json():null).then((data:{devices?:Device[]}|null)=>{
   if(data&&Array.isArray(data.devices))setDevices(data.devices);
  }).catch(()=>{});
 },[]);

 useEffect(()=>{
  // In a browser there is no bridge, so asking for it only painted a 404 in the console on every
  // staff page. The shells announce themselves in the user agent; ask only when one of ours is
  // talking. (24 Dec review)
  if(!isGymegShell(navigator.userAgent)){setState('missing');return;}
  let live=true;
  void fetch('/__gymeg/biometric',{cache:'no-store'}).then(r=>r.ok?r.json():null).then((data:BridgeState|null)=>{
   if(!live)return;
   // No bridge at all means a browser: nothing renders. A bridge that answers but reports the
   // device cannot do biometrics is a different case, and it needs a line the person can read.
   if(!data||typeof data.state!=='string'){setState('missing');return;}
   if(data.ready===false){setState('unsupported');return;}
   setState(data.state==='on'?'on':'off');
   if(data.enrolled)loadDevices();
  }).catch(()=>{if(live)setState('unsupported');});
  return()=>{live=false;};
 },[loadDevices]);

 if(state===null||state==='missing')return null;
 if(state==='unsupported')return <div className="account-menu-biometric-row">
  <div className="account-menu-biometric-head"><b>{t('الدخول بالبصمة','Fingerprint sign-in')}</b><small>{t('غير متاح','Unavailable')}</small></div>
  <small role="status">{t('البصمة غير متاحة على هذا الجهاز. تأكد من وجود قفل شاشة وبصمة مسجّلة في إعدادات الموبايل.','Fingerprint sign-in is not available on this device. Check that a screen lock and a fingerprint are set up in the phone settings.')}</small>
 </div>;

 // The shell answers 200 {"state":"off"} for every refusal it makes (a cancelled
 // fingerprint, no cookie, a refused authority, a server with no key), so the status
 // code alone cannot explain a dead tap. Name the case and record the answer.
 function reason(status:number){
  if(status===401)return t('سجّل الدخول تاني.','Sign in again.');
  if(status===403)return t('حسابك مش مسموح له يفعل البصمة في التطبيق ده.','Your account is not allowed to enable fingerprint sign-in in this app.');
  if(status===503)return t('غير متاح على السيرفر بعد.','Not available on this server yet.');
  return t('تعذر تفعيل البصمة. حاول مجددًا.','Could not enable fingerprint sign-in. Try again.');
 }
 async function enable(){
  setBusy(true);setNote('');
  try{
   const response=await fetch('/__gymeg/biometric/on',{cache:'no-store'});
   const data=await response.json().catch(()=>null) as {state?:string}|null;
   if(response.ok&&data?.state==='on'){setState('on');loadDevices();return;}
   // Readable from the app without a debugger attached: the answer and its reason.
   console.info('[gymeg-biometric] enable',{status:response.status,state:data?.state??null,reason:response.ok?'bridge-off':response.status});
   setNote(response.ok
    ?t('البصمة ما اتقبلتش. جرّب البصمة تاني أو استخدم كلمة المرور.','The fingerprint was cancelled or not accepted. Try again, or use your password.')
    :reason(response.status));
  }catch(error){
   console.info('[gymeg-biometric] enable failed',{error:String(error)});
   setNote(t('تعذر الاتصال.','Connection failed.'));
  }
  finally{setBusy(false);}
 }

 async function disable(){
  setBusy(true);setNote('');
  try{
   const response=await fetch('/__gymeg/biometric/off',{cache:'no-store'});
   if(response.ok){setState('off');setDevices([]);}
  }finally{setBusy(false);}
 }

 async function revoke(deviceId:string){
  setBusy(true);setNote('');
  try{
   const response=await fetch('/api/staff-device/revoke',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId})});
   if(response.ok)loadDevices();
  }finally{setBusy(false);}
 }

 async function signOutEverywhere(){
  setBusy(true);setNote('');
  try{
   const response=await fetch('/api/staff-device/revoke',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({all:true})});
   if(response.ok){setState('off');setDevices([]);setNote(t('تم إيقاف البصمة على كل الأجهزة.','Fingerprint sign-in is off on every device.'));}
  }finally{setBusy(false);}
 }

 return <div className="account-menu-biometric-row">
  <div className="account-menu-biometric-head">
   <b>{t('الدخول بالبصمة','Fingerprint sign-in')}</b>
   <small>{state==='on'?t('مفعّل على هذا الجهاز','On for this device'):t('متوقف','Off')}</small>
  </div>
  {state==='on'
   ?<button type="button" role="menuitem" className="account-menu-item" disabled={busy} onClick={()=>void disable()}>{t('إيقاف على هذا الجهاز','Turn off on this device')}</button>
   :<button type="button" role="menuitem" className="account-menu-item" disabled={busy} onClick={()=>void enable()}>{t('تشغيل البصمة','Turn on fingerprint sign-in')}</button>}
  {state==='on'&&devices&&devices.length>0&&<div className="account-menu-devices" role="group" aria-label={t('الأجهزة المسجّلة','Enrolled devices')}>
   {devices.map(device=><div key={device.deviceId} className="account-menu-device">
    <span>{device.label||t('جهاز','Device')}</span>
    <small>{device.client==='android-support'?'Support':'Manager'}</small>
    <button type="button" className="text-button" disabled={busy} onClick={()=>void revoke(device.deviceId)}>{t('إبطال','Revoke')}</button>
   </div>)}
   {devices.length>1&&<button type="button" className="text-button" disabled={busy} onClick={()=>void signOutEverywhere()}>{t('إيقاف على كل الأجهزة','Sign out everywhere')}</button>}
  </div>}
  {note&&<small role="status">{note}</small>}
 </div>;
}
