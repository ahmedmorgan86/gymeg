"use client";
import {useEffect,useState} from 'react';
import {isGymegShell} from './lib/biometric-ua';

type BridgeState={available?:boolean;strong?:boolean;label?:string};

/**
 * Fingerprint sign-in on the staff sign-in screen (manager and support apps).
 *
 * The native shell answers these two paths; in a browser they are ordinary 404s
 * so the control never renders. The device token stays inside the app: the shell
 * prompts, decrypts, exchanges the credential for a session cookie, and only the
 * outcome comes back here.
 */
export default function StaffBiometricSignIn({ar,busy,onBusy,onSignedIn}:{ar:boolean;busy:boolean;onBusy:(busy:boolean)=>void;onSignedIn:()=>void}){
 const t=(a:string,e:string)=>ar?a:e;
 const [state,setState]=useState<BridgeState|null>(null);
 const [message,setMessage]=useState('');
 // A failed attempt is news for a few seconds, not a permanent label on the sign-in
 // screen: it sat over the form and said nothing the person could act on.
 useEffect(()=>{if(!message)return;const timer=setTimeout(()=>setMessage(''),6000);return()=>clearTimeout(timer);},[message]);
 useEffect(()=>{
  let live=true;
  // Only the native shells answer the bridge. In a browser the probe is a 404 on
  // every visit, which shows up as a console error on the sign-in screen; the
  // shell announces itself in the user agent, so ask only when it is there.
  // Both markers are accepted: the shells shipped since the GymEG rename send
  // GymEGManagerAndroid / GymEGSupportAndroid, and the earlier ones sent the
  // GymOS names. Matching only the old marker is why "sign in with fingerprint"
  // stopped appearing on the published manager and support apps.
  if (!isGymegShell(navigator.userAgent)) return;
  void fetch('/__gymeg/biometric/signin/state',{cache:'no-store'}).then(r=>r.ok?r.json():null).then((data:BridgeState|null)=>{if(live&&data&&typeof data.available==='boolean')setState(data);}).catch(()=>{});
  return()=>{live=false;};
 },[]);
 if(!state?.available)return null;
 if(state.strong===false)return <p className="form-note" role="status">{t('بصمة هذا الجهاز غير كافية للدخول. استخدم البريد وكلمة المرور.','This device’s fingerprint is not strong enough to sign in. Use your email and password.')}</p>;
 async function signIn(){
  onBusy(true);setMessage('');
  try{
   const response=await fetch('/__gymeg/biometric/signin',{cache:'no-store'});
   const data=await response.json().catch(()=>null) as {status?:string}|null;
   if(data?.status==='signed_in'){onSignedIn();return;}
   setMessage(data?.status==='expired'
    ?t('انتهت صلاحية الدخول بالبصمة على هذا الجهاز. ادخل بكلمة المرور مرة واحدة لتفعيلها من جديد.','Fingerprint sign-in has expired on this device. Sign in with your password once to enable it again.')
    :t('مفتحش القفل بالبصمة. جرّب تاني، أو ادخل بالإيميل وكلمة المرور.','Fingerprint did not unlock. Try again, or sign in with your email and password.'));
  }catch{setMessage(t('تعذر الاتصال. حاول مجددًا.','Connection failed. Retry.'));}
  finally{onBusy(false);}
 }
 return <div className="staff-biometric-signin">
  <button type="button" className={"secondary "+"staff-biometric-button"} disabled={busy} onClick={()=>void signIn()}>
   {state.label?t(`دخول بالبصمة · ${state.label}`,`Sign in with fingerprint · ${state.label}`):t('دخول بالبصمة','Sign in with fingerprint')}
  </button>
  {message&&<p role="status">{message}</p>}
 </div>;
}
