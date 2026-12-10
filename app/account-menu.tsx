'use client';
import BrandImage from './brand-image';
import {photoNeedsFetch} from './lib/account-photo';
import {useEffect,useRef,useState} from 'react';
import {KeyRound,LogOut,Settings,UserRound} from 'lucide-react';
import type {ReactNode} from 'react';

// The avatar in the top bar opens the account menu, and it is the only place a
// person signs out: member app, admin console and support shell all use it. It also
// carries the password/PIN change and, where the device has it, the biometric
// switch, so the three things people look for are one tap from any screen.
export default function AccountMenu({initial,photo,ar,onSettings,onChangePin,biometric,onSignOut,defaultOpen=false,profileLink=false}:{
 initial:string;
 photo?:string|null;
 ar:boolean;
 onSettings:()=>void;
 /** Shown when the account can change its own password or PIN. */
 onChangePin?:()=>void;
 /** The biometric switch, when this device and app have one. */
 biometric?:ReactNode;
 onSignOut:()=>void;
 defaultOpen?:boolean;
 /** Member profiles are read-only and are not account settings. */
 profileLink?:boolean;
}){
 const t=(a:string,e:string)=>ar?a:e;
 const [open,setOpen]=useState(defaultOpen);
 // The console does not carry the photo in its packet, so the menu reads it once
 // from the account endpoint; the commercial shells pass it in instead.
 const [fetched,setFetched]=useState<string|null|undefined>(undefined);
 useEffect(()=>{
  if(profileLink||!photoNeedsFetch(photo))return;
  let alive=true;
  void fetch('/api/account/avatar').then(r=>r.ok?r.json():null).then(d=>{if(alive)setFetched(typeof d?.photo==='string'?d.photo:null);}).catch(()=>{if(alive)setFetched(null);});
  return()=>{alive=false;};
 },[photo,profileLink]);
 const shown=!profileLink&&photoNeedsFetch(photo)?fetched??null:photo;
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
  <button type="button" className="user-avatar" aria-haspopup="menu" aria-expanded={open} aria-label={profileLink?t('قائمة الحساب','Account menu'):t('إعدادات الحساب','Account settings')} onClick={()=>setOpen(v=>!v)}><BrandImage src={shown} label={initial} imgClassName="user-avatar-photo"/></button>
  {open&&<div className="account-menu" role="menu">
   <button type="button" role="menuitem" className="account-menu-item" onClick={()=>{setOpen(false);onSettings();}}>{profileLink?<UserRound size={16}/>:<Settings size={16}/>} {profileLink?t('بياناتي','My profile'):t('إعدادات الحساب','Account settings')}</button>
   {onChangePin&&<button type="button" role="menuitem" className="account-menu-item" onClick={()=>{setOpen(false);onChangePin();}}><KeyRound size={16}/>{t('تغيير الرقم السري','Change password')}</button>}
   {biometric&&<div className="account-menu-biometric">{biometric}</div>}
   <button type="button" role="menuitem" className="account-menu-item signout-item" onClick={()=>{setOpen(false);onSignOut();}}><LogOut size={16}/>{t('تسجيل الخروج','Sign out')}</button>
  </div>}
 </div>;
}
