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
 const [failed,setFailed]=useState(false);
 const t=(a:string,e:string)=>ar?a:e;
 const dialog=useRef<HTMLElement>(null);
 useDialogFocus(dialog,onClose);
 useEffect(()=>{
  if(ready||failed)return;
  const timer=setTimeout(()=>setFailed(true),LOAD_TIMEOUT_MS);
  return ()=>clearTimeout(timer);
 },[ready,failed]);
 const loaded=()=>{
  let text='';
  try{text=frame.current?.contentDocument?.body?.textContent??'';}
  catch{setFailed(true);setReady(false);return;}
  if(!text.trim()||/^\s*\{.*"error"/.test(text.trim())){setFailed(true);setReady(false);return;}
  setReady(true);
  setFailed(false);
 };
 return <div className="modal-backdrop">
  <section ref={dialog} tabIndex={-1} className="modal report-preview" role="dialog" aria-modal="true" aria-label={t('معاينة التقرير الشامل','Full report preview')}>
   <div className="card-head">
    <h2>{t('التقرير الشامل','Comprehensive report')}</h2>
    <div className="head-actions">
     <button className="button primary" disabled={!ready||failed} onClick={()=>{frame.current?.contentWindow?.focus();frame.current?.contentWindow?.print();}}>{t('طباعة / حفظ PDF','Print / Save PDF')}</button>
     <button className="button secondary" onClick={onClose}>{t('إغلاق','Close')}</button>
    </div>
   </div>
   {failed&&<p role="alert">{t('تعذر تجهيز التقرير. حدّث البيانات أو قلل الفترة، واستخدم Excel للتقارير الكبيرة.','Could not prepare report. Refresh data, narrow the period, or use Excel for large reports.')}</p>}
   {!ready&&!failed&&<p role="status">{t('جارٍ تجهيز كل سجلات التقرير… التقرير الكبير ممكن ياخد 15–30 ثانية.','Preparing all report records… a large report can take 15-30 seconds.')}</p>}
   <iframe title={t('التقرير الكامل','Complete report')} ref={frame} src={url} onLoad={loaded}/>
  </section>
 </div>;
}
