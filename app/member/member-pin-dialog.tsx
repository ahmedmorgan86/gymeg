"use client";
import {useEffect,useRef} from 'react';
import MemberPinForm from './member-pin-form';

/** Change PIN in its own dialog: the form is never rendered inline in the page. */
export default function MemberPinDialog({ar,close,onChanged}:{ar:boolean;close:()=>void;onChanged:()=>void}){
  const t=(a:string,e:string)=>ar?a:e;
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    // The first field, not the Close button: someone who opened this dialog came to type a
    // PIN, and a keyboard user should not have to Tab past Close to reach the first box.
    (root.current?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea')??root.current?.querySelector<HTMLElement>('button'))?.focus();
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.stopPropagation();close();return;}
      // Tab has to stay inside the dialog: without this the focus walks out into the page
      // behind the backdrop, which the backdrop hides from view.
      if(e.key!=='Tab')return;
      const focusable=root.current?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])');
      if(!focusable||focusable.length===0)return;
      const first=focusable[0],last=focusable[focusable.length-1];
      const active=document.activeElement as HTMLElement|null;
      if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
      else if(e.shiftKey&&(active===first||!active||!root.current?.contains(active))){e.preventDefault();last.focus();}
    };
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
