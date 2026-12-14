"use client";
import {useRef,type RefObject} from 'react';
import MemberPinForm from './member-pin-form';
import {useDialogFocus} from '../lib/use-dialog-focus';

/** Change PIN in its own dialog: the form is never rendered inline in the page. */
export default function MemberPinDialog({ar,close,onChanged,restoreTo}:{ar:boolean;close:()=>void;onChanged:()=>void;restoreTo?:RefObject<HTMLElement|null>}){
  const t=(a:string,e:string)=>ar?a:e;
  const root=useRef<HTMLDivElement>(null);
  // The first field, not the Close button: someone who opened this dialog came to type a
  // PIN, and a keyboard user should not have to Tab past Close to reach the first box.
  useDialogFocus(root,close,{initial:'input:not([type=hidden]),select,textarea',restoreTo});
  return <div className="modal-backdrop" dir={ar?'rtl':'ltr'} lang={ar?'ar':'en'} onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
    <section ref={root} role="dialog" aria-modal="true" aria-label={t('تغيير الرقم السري','Change PIN')} className="modal">
      <div className="modal-top"><button type="button" className="button secondary" onClick={close}>{t('إغلاق','Close')}</button></div>
      <MemberPinForm ar={ar} mandatory={false} onChanged={()=>{onChanged();close();}}/>
    </section>
  </div>;
}
