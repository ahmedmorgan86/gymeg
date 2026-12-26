"use client";
import {useEffect,useRef,useState} from 'react';
import {useDialogFocus} from './lib/use-dialog-focus';

// The report is rendered by /api/reports/export inside this frame. A frame the browser refuses to
// load - the security header saying no, a network failure, an empty answer - never fires onError,
// so the person used to get the browser's own error page and a Print button that would print it.
// Every way the frame can come back useless has to end in our sentence instead: a JSON error body,
// a document with nothing in it, a document we cannot read, or nothing at all within the wait.
// The wait is 90 seconds, not 10: a month of records takes 1.5-15 seconds to render on the club's
// server, and a report that was still on its way was being reported to the club as a failure.
const LOAD_TIMEOUT_MS=90000;

export default function ReportPreview({url,ar,onClose}:{url:string;ar:boolean;onClose:()=>void}){
 const frame=useRef<HTMLIFrameElement>(null);
 const [ready,setReady]=useState(false);
 const [failure,setFailure]=useState<'none'|'expired'|'other'>('none');
 const t=(a:string,e:string)=>ar?a:e;
 const dialog=useRef<HTMLElement>(null);
 useDialogFocus(dialog,onClose);
 useEffect(()=>{
  if(ready||failure!=='none')return;
  const timer=setTimeout(()=>setFailure('other'),LOAD_TIMEOUT_MS);
  return ()=>clearTimeout(timer);
 },[ready,failure]);
 const loaded=()=>{
  let text='';
  try{text=frame.current?.contentDocument?.body?.textContent??'';}
  catch{setFailure('other');setReady(false);return;}
  const trimmed=text.trim();
  if(!trimmed){setFailure('other');setReady(false);return;}
  if(/^\s*\{.*"error"/.test(trimmed)){
   // A dead session is not a report problem. The route answers 401 with `auth`, and the person is
   // told to sign in again instead of being sent to narrow a period that was never the issue
   // (23 December 2026).
   let code='';
   try{code=String((JSON.parse(trimmed) as {error?:unknown}).error??'');}catch{}
   setFailure(code==='auth'||code==='unauthenticated'?'expired':'other');
   setReady(false);
   return;
  }
  setReady(true);
  setFailure('none');
 };
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section ref={dialog} tabIndex={-1} className="modal report-preview" role="dialog" aria-modal="true" aria-label={t('معاينة التقرير الشامل','Full report preview')}>
   <div className="card-head">
    <h2>{t('التقرير الشامل','Comprehensive report')}</h2>
    <div className="head-actions">
     <button className="button primary" disabled={!ready||failure!=='none'} onClick={()=>{frame.current?.contentWindow?.focus();frame.current?.contentWindow?.print();}}>{t('طباعة / حفظ PDF','Print / Save PDF')}</button>
     <button className="button secondary" onClick={onClose}>{t('إغلاق','Close')}</button>
    </div>
   </div>
   {failure==='expired'&&<p role="alert">{t('انتهت جلستك. سجّل الدخول من جديد لعرض التقرير.','Your session ended. Sign in again to open the report.')} <a href="/sign-in">{t('تسجيل الدخول','Sign in')}</a></p>}
   {failure==='other'&&<p role="alert">{t('تعذر تجهيز التقرير. حدّث البيانات أو قلل الفترة، واستخدم Excel للتقارير الكبيرة.','Could not prepare report. Refresh data, narrow the period, or use Excel for large reports.')}</p>}
   {!ready&&failure==='none'&&<p role="status">{t('جارٍ تجهيز كل سجلات التقرير… التقرير الكبير ممكن ياخد 15–30 ثانية.','Preparing all report records… a large report can take 15-30 seconds.')}</p>}
   <iframe title={t('التقرير الكامل','Complete report')} ref={frame} src={url} onLoad={loaded}/>
  </section>
 </div>;
}
