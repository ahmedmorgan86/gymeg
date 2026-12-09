'use client';
import BrandImage from './brand-image';
import {photoNeedsFetch} from './lib/account-photo';
import {useEffect,useRef,useState} from 'react';
import {LogOut,Settings} from 'lucide-react';

// The avatar in the top bar opens a small account menu. Signing out lived only at
// the bottom of the sidebar, which on a phone sits at the end of a drawer the user
// has to open first, so the club owner could not find it.
export default function AccountMenu({initial,photo,ar,onSettings,onSignOut,defaultOpen=false}:{
 initial:string;
 photo?:string|null;
 ar:boolean;
 onSettings:()=>void;
 onSignOut:()=>void;
 defaultOpen?:boolean;
}){
 const t=(a:string,e:string)=>ar?a:e;
 const [open,setOpen]=useState(defaultOpen);
 // The console does not carry the photo in its packet, so the menu reads it once
 // from the account endpoint; the commercial shells pass it in instead.
 const [fetched,setFetched]=useState<string|null|undefined>(undefined);
 useEffect(()=>{
  if(!photoNeedsFetch(photo))return;
  let alive=true;
  void fetch('/api/account/avatar').then(r=>r.ok?r.json():null).then(d=>{if(alive)setFetched(typeof d?.photo==='string'?d.photo:null);}).catch(()=>{if(alive)setFetched(null);});
  return()=>{alive=false;};
 },[photo]);
 const shown=photoNeedsFetch(photo)?fetched??null:photo;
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
  <button type="button" className="user-avatar" aria-haspopup="menu" aria-expanded={open} aria-label={t('إعدادات الحساب','Account settings')} onClick={()=>setOpen(v=>!v)}><BrandImage src={shown} label={initial} imgClassName="user-avatar-photo"/></button>
  {open&&<div className="account-menu" role="menu">
   <button type="button" role="menuitem" className="account-menu-item" onClick={()=>{setOpen(false);onSettings();}}><Settings size={16}/>{t('إعدادات الحساب','Account settings')}</button>
   <button type="button" role="menuitem" className="account-menu-item signout-item" onClick={()=>{setOpen(false);onSignOut();}}><LogOut size={16}/>{t('تسجيل الخروج','Sign out')}</button>
  </div>}
 </div>;
}
