'use client';
import Image from 'next/image';
import {useEffect, useRef, useState} from 'react';

// Three screenshots of the real system, shown before anyone signs up. They are pictures, not a
// sandbox: nothing here creates a club, a member or a session, and the captions say so.
const SCREENS = [
  {
    src: '/images/tour/1-dashboard.webp',
    ar: 'لوحة النادي: حضور اليوم، الاشتراكات، والتحصيل في شاشة واحدة.',
    en: 'The club dashboard: today\'s check-ins, memberships and collections on one screen.',
  },
  {
    src: '/images/tour/2-add-member.webp',
    ar: 'إضافة عضو: الاسم والهاتف والبريد والباقة والدفعة الأولى في نفس الحفظ.',
    en: 'Adding a member: name, phone, email, plan and the first payment in one save.',
  },
  {
    src: '/images/tour/3-invoice.webp',
    ar: 'فاتورة البيع: تفاصيلها جانب القائمة، وتحصيل القسط من نفس المكان.',
    en: 'An invoice: its details beside the list, and the installment collected from the same place.',
  },
];

export default function SystemTour({open,en,onClose}:{open:boolean;en:boolean;onClose:()=>void}){
  const panel=useRef<HTMLDivElement|null>(null);
  const closeButton=useRef<HTMLButtonElement|null>(null);
  const [index,setIndex]=useState(0);
  const t=(ar:string,en_:string)=>en?en_:ar;

  useEffect(()=>{
    if(!open)return;
    const previous=document.activeElement as HTMLElement|null;
    closeButton.current?.focus();
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();onClose();return;}
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();
        // The arrow that points forward is the one that follows the reading direction: in Arabic
        // that is the left arrow, in English the right one. Before this, ArrowRight always went
        // forward, so on the Arabic page the arrow pointing forward moved the tour backwards
        // (23 December 2026).
        const forward=e.key===(en?'ArrowRight':'ArrowLeft');
        setIndex(i=>forward?(i+1)%SCREENS.length:(i-1+SCREENS.length)%SCREENS.length);
        return;
      }
      if(e.key==='Tab'&&panel.current){
        const focusable=[...panel.current.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.hasAttribute('disabled'));
        if(!focusable.length)return;
        const first=focusable[0],last=focusable[focusable.length-1];
        if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
        else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      }
    };
    document.addEventListener('keydown',onKey);
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{document.removeEventListener('keydown',onKey);document.body.style.overflow=overflow;previous?.focus();};
  },[open,onClose,en]);

  if(!open)return null;
  const screen=SCREENS[index];
  return <div className="system-tour" role="dialog" aria-modal="true" aria-labelledby="system-tour-title">
    <div className="system-tour-scrim" onClick={onClose}/>
    <div className="system-tour-panel" ref={panel}>
      <header>
        <div>
          <h2 id="system-tour-title">{t('جولة في النظام','A look inside the system')}</h2>
          <small>{t('صور من النظام الحقيقي. لا تسجيل ولا إدخال بيانات هنا.','Screenshots of the real system. No sign-up and no data entry here.')}</small>
        </div>
        <button ref={closeButton} type="button" className="system-tour-close" onClick={onClose} aria-label={t('إغلاق','Close')}>✕</button>
      </header>
      <figure>
        <Image src={screen.src} width={1280} height={800} sizes="(max-width: 700px) 92vw, 900px" alt={en?screen.en:screen.ar}/>
        <figcaption>{en?screen.en:screen.ar}</figcaption>
        <p style={{margin:'6px 0 0',fontSize:12,opacity:.75}}>{t('بيانات تجريبية للعرض.','Sample data for display.')}</p>
      </figure>
      <footer>
        <button type="button" onClick={()=>setIndex(i=>(i-1+SCREENS.length)%SCREENS.length)}>{t('السابق','Previous')}</button>
        <span aria-live="polite" dir="ltr">{index+1} / {SCREENS.length}</span>
        <button type="button" onClick={()=>setIndex(i=>(i+1)%SCREENS.length)}>{t('التالي','Next')}</button>
      </footer>
    </div>
  </div>;
}
