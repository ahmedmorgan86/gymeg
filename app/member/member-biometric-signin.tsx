"use client";
import {useEffect,useState} from 'react';
import {isGymegShell} from '../lib/biometric-ua';

type BridgeState={available?:boolean;strong?:boolean;label?:string};

/**
 * Fingerprint sign-in on the member sign-in screen.
 *
 * The native shell answers these two paths; in a browser they are ordinary 404s
 * so the control never renders. The device token stays inside the app: the shell
 * prompts, decrypts, exchanges the credential for a session cookie, and only the
 * outcome comes back here.
 */
export default function MemberBiometricSignIn({ar,busy,onBusy,onSignedIn}:{ar:boolean;busy:boolean;onBusy:(busy:boolean)=>void;onSignedIn:()=>void}){
 const t=(a:string,e:string)=>ar?a:e;
 const [state,setState]=useState<BridgeState|null>(null);
 const [message,setMessage]=useState('');
 useEffect(()=>{
  let live=true;
  // Only the native shells answer the bridge. In a browser the probe is a 404 on
  // every visit, which shows up as a console error on the sign-in screen; the
  // shell announces itself in the user agent, so ask only when it is there.
  // Both markers are accepted: the shells shipped since the GymEG rename send
  // GymEGMembersAndroid, and the earlier ones sent GymOSMemberAndroid. Matching
  // only the old marker is why "sign in with fingerprint" stopped appearing on
  // the published app even though the bridge behind it still answered.
  if (!isGymegShell(navigator.userAgent)) return;
  void fetch('/__gymeg/biometric/signin/state',{cache:'no-store'}).then(r=>r.ok?r.json():null).then((data:BridgeState|null)=>{if(live&&data&&typeof data.available==='boolean')setState(data);}).catch(()=>{});
  return()=>{live=false;};
 },[]);
 if(!state?.available)return null;
 if(state.strong===false)return <p className="member-login-hint" role="status">{t('بصمة هذا الجهاز غير كافية للدخول. استخدم رقم الموبايل والرقم السري.','This device’s fingerprint is not strong enough to sign in. Use your phone and PIN.')}</p>;
 async function signIn(){
  onBusy(true);setMessage('');
  try{
   const response=await fetch('/__gymeg/biometric/signin',{cache:'no-store'});
   const data=await response.json().catch(()=>null) as {status?:string}|null;
   const status=data?.status??'unknown';
   if(status==='signed_in'){onSignedIn();return;}
   // Each outcome says what the member can actually do next. The old line was one catch-all, so a
   // cancelled prompt, a spent credential and a broken one all read the same and none of them
   // told anyone what to do. The short code at the end makes a screenshot enough to know which
   // one it was without asking for the phone.
   if(status==='no_credential'){
    // The shell has already dropped the unusable key. Hiding the button is the other half: a door
    // that stays visible after its key is gone invites the same failure again.
    setState({available:false});
    setMessage(t('البصمة محتاجة تفعيل من جديد — ادخل بالرقم السري مرة واحدة. (E-1)','Fingerprint needs setting up again — sign in with your PIN once. (E-1)'));
    return;
   }
   if(status==='expired'){
    setMessage(t('انتهت صلاحية الدخول بالبصمة على هذا الجهاز. ادخل بالرقم السري مرة واحدة لتفعيلها من جديد. (E-4)','Fingerprint sign-in has expired on this device. Sign in with your PIN once to enable it again. (E-4)'));
    return;
   }
   if(status==='key_error'){
    // The credential is still on the device; its key could not be opened this time. Nothing is
    // deleted, so a PIN sign-in re-enrols it and the next tap works.
    setMessage(t('البصمة محتاجة تفعيل من جديد — ادخل بالرقم السري مرة واحدة. (E-6)','Fingerprint needs setting up again — sign in with your PIN once. (E-6)'));
    return;
   }
   if(status==='cancelled'){
    setMessage(t('البصمة اتلغت أو خدت وقت. جرّب تاني. (E-2)','The fingerprint was cancelled or timed out. Try again. (E-2)'));
    return;
   }
   setMessage(t(`لم يكتمل فتح القفل بالبصمة. (E-3: ${status})`,`Fingerprint unlock was not completed. (E-3: ${status})`));
  }catch{setMessage(t('تعذر الاتصال. حاول مجددًا. (E-5)','Connection failed. Retry. (E-5)'));}
  finally{onBusy(false);}
 }
 return <div className="member-biometric-signin">
  <button type="button" className="button secondary" disabled={busy} onClick={()=>void signIn()}>{t('دخول بالبصمة','Sign in with fingerprint')}</button>
  {message&&<p role="status">{message}</p>}
 </div>;
}
