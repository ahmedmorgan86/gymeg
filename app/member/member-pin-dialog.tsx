"use client";
import {useEffect,useRef} from 'react';
import MemberPinForm from './member-pin-form';

/** Change PIN in its own dialog: the form is never rendered inline in the page. */
export default function MemberPinDialog({ar,close,onChanged}:{ar:boolean;close:()=>void;onChanged:()=>void}){
  const t=(a:string,e:string)=>ar?a:e;
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    root.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();close();}};
    document.addEventListener('keydown',onKey);
    return()=>{document.removeEventListener('keydown',onKey);previous?.focus();};
  },[close]);
  return <div className="modal-backdrop" dir={ar?'rtl':'ltr'} lang={ar?'ar':'en'} onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
    <section ref={root} role="dialog" aria-modal="true" aria-label={t('تغيير الرقم السري','Change PIN')} className="modal">
      <div className="modal-top"><button type="button" className="button secondary" onClick={close}>{t('إغلاق','Close')}</button></div>
      <MemberPinForm ar={ar} mandatory={false} onChanged={()=>{onChanged();close();}}/>
    </section>
  </div>;
}
