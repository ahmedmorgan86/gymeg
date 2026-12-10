"use client";
import {useEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import {X} from 'lucide-react';
import MemberPinForm from './member-pin-form';

/**
 * Changing a PIN opens in its own window instead of unfolding down the profile page.
 * The forced change after a PIN reset uses the same dialog and cannot be dismissed:
 * there is no close button, Escape is ignored and the backdrop is inert.
 */
export default function MemberPinDialog({ar,mandatory,onChanged,onClose,footer}:{
 ar:boolean;
 mandatory:boolean;
 onChanged:()=>void;
 onClose?:()=>void;
 footer?:ReactNode;
}){
 const t=(a:string,e:string)=>ar?a:e;
 const panel=useRef<HTMLDivElement|null>(null);
 const dismissible=!mandatory&&Boolean(onClose);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;
  const scrollport=document.querySelector<HTMLElement>('.member-app-scroll');
  const overflow=scrollport?.style.overflowY??'';
  if(scrollport)scrollport.style.overflowY='hidden';
  panel.current?.querySelector<HTMLElement>('input:not(:disabled)')?.focus();
  return()=>{if(scrollport)scrollport.style.overflowY=overflow;previous?.focus();};
 },[]);
 const onKeyDown=(e:React.KeyboardEvent<HTMLDivElement>)=>{
  if(e.key==='Escape'&&dismissible){e.stopPropagation();onClose?.();return;}
  if(e.key!=='Tab')return;
  const nodes=Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]')??[]);
  const first=nodes[0],last=nodes.at(-1);
  if(!first||!last)return;
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
 };
 return <div className="member-pin-backdrop" onKeyDown={onKeyDown}>
  <div ref={panel} className={"member-pin-dialog"+(mandatory?" member-pin-dialog-mandatory":"")} role="dialog" aria-modal="true"
   aria-label={mandatory?t('غيّر الرقم السري أولًا','Change your PIN first'):t('تغيير الرقم السري','Change PIN')}>
   {dismissible&&<button type="button" className="member-pin-close" onClick={onClose} aria-label={t('إغلاق','Close')}><X size={18}/></button>}
   <MemberPinForm ar={ar} mandatory={mandatory} onChanged={onChanged}/>
   {footer&&<div className="member-pin-dialog-footer">{footer}</div>}
  </div>
 </div>;
}
