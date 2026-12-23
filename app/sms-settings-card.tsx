'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {displayDateTime} from './lib/display-date'
import {actionReason} from './lib/action-reasons'
type View={configured:boolean;usernameHint?:string;updatedAt?:string;lastTestAt?:string|null;lastTestOk?:boolean|null;testsLeft:number;enabled?:boolean;source?:'server'};
const MESSAGES:Record<string,[string,string]>={
 licenseReadOnly:['ناديك لم يُفعّل بعد أو انتهى ترخيصه، فلم يُحفظ أي تعديل. افتح الأندية والتراخيص لبدء التجربة أو التجديد.','Your club is not active yet or its licence has ended, so nothing was saved. Open Clubs & licenses to start the free trial or renew.'],
 supportReadOnly:['جلسة دعم للقراءة فقط؛ لا يمكن تعديل بيانات النادي.','Read-only support session; club records cannot be edited.'],
 badCredentials:['اسم المستخدم أو كلمة المرور غير صحيحين. انسخهما من الشاشة الرئيسية للتطبيق.','Username or password is wrong. Copy them from the app Home tab.'],
 noDevice:['لا يوجد هاتف مسجل بهذا الحساب. شغّل الخدمة (Start Service) أولًا.','No phone is registered for this account. Press Start Service first.'],
 unreachable:['تعذر الوصول إلى بوابة الرسائل. حاول بعد قليل.','Could not reach SMS Gateway. Try again shortly.'],
 invalidCredentials:['صيغة اسم المستخدم أو كلمة المرور غير صالحة.','Username or password format is not valid.'],
 invalidNumber:['رقم الاختبار غير صالح. اكتبه بالصيغة الدولية مثل 2010xxxxxxxx.','Test number is not valid. Use international format.'],
 testLimit:['وصلت للحد اليومي لرسائل الاختبار.','Daily test limit reached.'],
 notEnabled:['إرسال SMS غير مفعّل على الخادم بعد.','SMS sending is not enabled on the server yet.'],
 serverManaged:['الحساب مربوط من إعدادات الخادم. لاختبار الإرسال من هنا احفظ البيانات في النموذج أعلاه.','This account is linked through server settings. To test from here, save the details in the form above.'],
 notConfigured:['إعداد SMS غير متاح على الخادم.','SMS setup is not available on the server.'],
 forbidden:['غير مسموح.','Not allowed.']};
export default function SmsSettingsCard({owner,branch,ar}:{owner:string;branch:string;ar:boolean}){
 const t=(a:string,b:string)=>ar?a:b,[view,setView]=useState<View|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState('');
 const headers={'Content-Type':'application/json','X-GymOS-Tenant':owner};
 const [tick,setTick]=useState(0),load=async()=>{setTick(n=>n+1);};
 useEffect(()=>{let live=true;fetch('/api/sms-settings?branch='+encodeURIComponent(branch),{headers:{'X-GymOS-Tenant':owner}}).then(r=>r.ok?r.json():null).then(v=>{if(live)setView(v);}).catch(()=>{if(live)setView(null);});return()=>{live=false;};},[branch,owner,tick]);
 async function call(body:Record<string,unknown>){setBusy(true);setNote('');try{const r=await fetch('/api/sms-settings',{method:'POST',headers,body:JSON.stringify({...body,branch}),signal:AbortSignal.timeout(30000)});const j=await r.json().catch(()=>({}));if(!r.ok){const m=MESSAGES[j.error];setNote(m?(ar?m[0]:m[1]):actionReason(j.error,ar).text);return false;}return j;}catch{setNote(t('تعذر الاتصال.','Connection failed.'));return false;}finally{setBusy(false);}}
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget,f=new FormData(form);const r=await call({action:'save',username:String(f.get('username')??'').trim(),password:String(f.get('password')??'')});if(r){form.reset();setNote(t('تم التحقق من الحساب وحفظه.','Account verified and saved.'));await load();}}
 async function test(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);const r=await call({action:'test',to:String(f.get('to')??'')});if(r){setNote(t('أُرسلت رسالة الاختبار إلى هاتف النادي. تحقق من وصولها على رقمك.','Test message sent through the club phone. Check it arrived on your number.'));await load();}else await load();}
 async function remove(){if(!window.confirm(t('حذف بيانات بوابة الرسائل لهذا الفرع؟','Remove the SMS Gateway account for this branch?')))return;if(await call({action:'remove'})){setNote(t('تم الحذف.','Removed.'));await load();}}
 if(!view)return <section className="card" id="sms-settings"><h2>{t('إعداد SMS لهذا النادي','This club\'s SMS setup')}</h2><p className="form-note">{t('الإعداد غير متاح الآن.','Setup is not available right now.')}</p></section>;
 return <section className="card" id="sms-settings"><h2>{t('إعداد SMS لهذا النادي','This club\'s SMS setup')}</h2>
 <p>{view.configured?t('الحساب مرتبط: ','Account connected: ')+(view.usernameHint??''):t('لم يُربط حساب بعد. أدخل بيانات تطبيق بوابة الرسائل من هاتف النادي.','No account yet. Enter the SMS Gateway app details from the club phone.')}</p>
 <form method="post" onSubmit={e=>void save(e)} autoComplete="off"><label>{t('اسم المستخدم','Username')}<input name="username" required minLength={3} maxLength={64} autoComplete="off" spellCheck={false}/></label><label>{t('كلمة المرور','Password')}<input name="password" type="password" required minLength={6} maxLength={100} autoComplete="new-password"/></label><button className="button primary" disabled={busy}>{view.configured?t('استبدال وحفظ','Replace and save'):t('تحقق وحفظ','Verify and save')}</button></form>
 {view.configured&&<><form method="post" onSubmit={e=>void test(e)}><label>{t('رقمك لاختبار الإرسال','Your number for a test message')}<input name="to" type="tel" required inputMode="tel" placeholder="2010xxxxxxxx" autoComplete="off"/></label><button className="button secondary" disabled={busy||view.testsLeft<1}>{t('إرسال رسالة اختبار','Send a test message')}</button></form>
 <p className="form-note">{view.lastTestAt?t('آخر اختبار: ','Last test: ')+displayDateTime(view.lastTestAt,ar)+(view.lastTestOk?t(' (أُرسلت)',' (sent)'):t(' (فشلت)',' (failed)'))+' · ':''}{t('متبقي اليوم: ','Left today: ')+view.testsLeft}</p>
 <button type="button" className="text-button" disabled={busy} onClick={()=>void remove()}>{t('حذف الحساب','Remove account')}</button></>}
 {view.enabled===false&&<p className="form-note">{t('إرسال SMS غير مفعّل على الخادم بعد: يمكنك الحفظ الآن وسيعمل الاختبار بعد التفعيل.','Server-side SMS sending is not enabled yet: you can save now; the test works after it is enabled.')}</p>}
 {note&&<p role="status" className="form-note">{note}</p>}</section>;
}
