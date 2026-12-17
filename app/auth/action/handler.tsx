"use client";
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import Copyright from '../../copyright';
import {passwordRuleMessage,passwordRuleProblem,passwordSubmitMessage} from '../../lib/password-rule';

type State='loading'|'ready'|'done'|'error';

export default function ActionHandler(){
 const params=useSearchParams();
 const mode=params.get('mode')??'';
 const oobCode=params.get('oobCode')??'';
 const [ar,setAr]=useState(true),[state,setState]=useState<State>('loading'),[email,setEmail]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const t=(a:string,b:string)=>ar?a:b;
 const isVerify=mode==='verifyEmail';
 const isReset=mode==='resetPassword';
 // Supabase recovery: /auth/callback already verified the token and opened a
 // session, then redirected here WITHOUT an oobCode. The form submits
 // action:'update' against that session. Firebase links always carry oobCode.
 const sessionReset=isReset&&!oobCode;
 useEffect(()=>{
  // The link check is a fetch that can outlive a quick back-navigation; without the abort and the
  // cancelled flag the response lands on a screen the person already left and writes state into it
  // (async-after-unmount sweep, 2026-12-17).
  const controller=new AbortController();
  let cancelled=false;
  const run=async()=>{
   if(sessionReset){setState('ready');return;}
   if(!oobCode||(!isReset&&!isVerify)){setState('error');setMessage('');return;}
   try{
    const r=await fetch('/api/password',{signal:controller.signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(isVerify?{action:'verify-email',oobCode}:{action:'reset-info',oobCode})});
    if(cancelled)return;
    if(r.ok){
     if(isVerify){setState('done');setMessage(t('تم تأكيد بريدك الإلكتروني. يمكنك تسجيل الدخول الآن.','Your email is confirmed. You can sign in now.'));}
     else{const d=await r.json() as {email?:string};setEmail(d.email??'');setState('ready');}
    }else setState('error');
   }catch{setState('error');}
  };
  void run();
  return ()=>{cancelled=true;controller.abort();};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[mode,oobCode,sessionReset]);
 const invalidLink=t('الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.','This link is invalid or expired. Request a fresh one.');
 return <main className="auth-shell" dir={ar?'rtl':'ltr'}><section className="auth-card"><div style={{display:'flex',gap:'8px',justifyContent:'space-between',alignItems:'center',marginBottom:'18px'}}><p className="eyebrow" style={{margin:0,fontSize:'14px',fontWeight:900,letterSpacing:'0.22em',color:'var(--pt-text)'}}>GymEG</p><button onClick={()=>setAr(!ar)}>{ar?'EN':'ع'}</button></div>
  <h1>{isVerify?t('تأكيد البريد الإلكتروني','Confirm email'):t('كلمة مرور جديدة','New password')}</h1>
  {state==='loading'&&<p role="status">{t('جارٍ التحقق من الرابط…','Checking the link…')}</p>}
  {state==='error'&&<><p role="alert">{message||invalidLink}</p><Link href="/forgot-password">{t('طلب رابط جديد','Request a fresh link')}</Link></>}
  {state==='done'&&<><p role="status">{message}</p><Link href="/sign-in">{t('تسجيل الدخول','Sign in')}</Link></>}
  {state==='ready'&&<form method="post" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(f.get('password')!==f.get('confirm')){setMessage(t('كلمتا المرور غير متطابقتين.','Passwords do not match.'));return;}const problem=passwordRuleProblem(f.get('password'));if(problem){setMessage(passwordRuleMessage(ar));return;}setBusy(true);setMessage('');try{const r=await fetch('/api/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sessionReset?{action:'update',password:f.get('password')}:{action:'reset-confirm',oobCode,password:f.get('password')})});if(!r.ok){const body=await r.json().catch(()=>null) as {error?:string}|null;setMessage(passwordSubmitMessage(r.status,body?.error,ar));return;}setState('done');setMessage(t('تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.','Password updated. You can sign in now.'));}catch{setMessage(t('تعذر الاتصال.','Connection failed.'));}finally{setBusy(false);}}}>
   {email&&<p>{email}</p>}
   <label>{t('كلمة المرور الجديدة — 12 حرفًا على الأقل','New password — at least 12 characters')}<input name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required/></label>
   <label>{t('تأكيد كلمة المرور','Confirm password')}<input name="confirm" type="password" minLength={12} maxLength={128} autoComplete="new-password" required/></label>
   <p role="status">{message}</p>
   <button className="button primary" disabled={busy}>{busy?t('جارٍ الحفظ…','Saving…'):t('حفظ كلمة المرور','Save password')}</button>
  </form>}
 </section><footer className="ownership-footer"><Copyright/></footer></main>;
}
