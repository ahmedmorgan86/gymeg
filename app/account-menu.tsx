'use client';
import {useEffect,useRef,useState} from 'react';
import {LogOut,Settings} from 'lucide-react';

// The avatar in the top bar opens a small account menu. Signing out lived only at
// the bottom of the sidebar, which on a phone sits at the end of a drawer the user
// has to open first, so the club owner could not find it.
export default function AccountMenu({initial,ar,onSettings,onSignOut,defaultOpen=false}:{
 initial:string;
 ar:boolean;
 onSettings:()=>void;
 onSignOut:()=>void;
 defaultOpen?:boolean;
}){
 const t=(a:string,e:string)=>ar?a:e;
 const [open,setOpen]=useState(defaultOpen);
 const wrap=useRef<HTMLDivElement|null>(null);
 useEffect(()=>{
  if(!open)return;
  const down=(e:PointerEvent)=>{if(wrap.current&&!wrap.current.contains(e.target as Node))setOpen(false);};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('pointerdown',down);
  document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('pointerdown',down);document.removeEventListener('keydown',key);};
 },[open]);
 return <div className="account-menu-wrap" ref={wrap}>
  <button type="button" className="user-avatar" aria-haspopup="menu" aria-expanded={open} aria-label={t('إعدادات الحساب','Account settings')} onClick={()=>setOpen(v=>!v)}>{initial}</button>
  {open&&<div className="account-menu" role="menu">
   <button type="button" role="menuitem" className="account-menu-item" onClick={()=>{setOpen(false);onSettings();}}><Settings size={16}/>{t('إعدادات الحساب','Account settings')}</button>
   <button type="button" role="menuitem" className="account-menu-item signout-item" onClick={()=>{setOpen(false);onSignOut();}}><LogOut size={16}/>{t('تسجيل الخروج','Sign out')}</button>
  </div>}
 </div>;
}
