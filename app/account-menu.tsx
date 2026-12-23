'use client';
import BrandImage from './brand-image';
import {photoNeedsFetch} from './lib/account-photo';
import {useEffect,useRef,useState} from 'react';
import {Bell,KeyRound,LogOut,Settings} from 'lucide-react';
import type {ReactNode} from 'react';

// The avatar in the top bar opens the account menu, and it is the only place a
// person signs out: member app, admin console and support shell all use it. It also
// carries the password/PIN change and, where the device has it, the biometric
// switch, so the three things people look for are one tap from any screen.
export default function AccountMenu({initial,photo,ar,onSettings,onChangePin,biometric,onSignOut,onNotifications,unread=0,defaultOpen=false,photoFromAccount=true}:{
 initial:string;
 photo?:string|null;
 ar:boolean;
 onSettings:()=>void;
 /** Shown when the account can change its own password or PIN; the trigger is passed so the dialog can put focus back on it. */
 onChangePin?:(trigger:HTMLElement|null)=>void;
 /** The biometric switch, when this device and app have one. */
 biometric?:ReactNode;
 onSignOut:()=>void;
 /** Opens the notification panel; only drawn below 430px, where the bell leaves the top bar. */
 onNotifications?:()=>void;
 unread?:number;
 defaultOpen?:boolean;
 /** The member app carries the member's own photo, and its session is not an account session:
  *  asking /api/account/avatar there answered 403 after a PIN login. False means "never ask". */
 photoFromAccount?:boolean;
}){
 const t=(a:string,e:string)=>ar?a:e;
 const [open,setOpen]=useState(defaultOpen);
 // The console does not carry the photo in its packet, so the menu reads it once
 // from the account endpoint; the commercial shells pass it in instead.
 const [fetched,setFetched]=useState<string|null|undefined>(undefined);
 useEffect(()=>{
  if(!photoFromAccount)return;
  if(!photoNeedsFetch(photo))return;
  let alive=true;
  void fetch('/api/account/avatar').then(r=>r.ok?r.json():null).then(d=>{if(alive)setFetched(typeof d?.photo==='string'?d.photo:null);}).catch(()=>{if(alive)setFetched(null);});
  return()=>{alive=false;};
 },[photo,photoFromAccount]);
 const shown=photoFromAccount&&photoNeedsFetch(photo)?fetched??null:photo;
 const wrap=useRef<HTMLDivElement|null>(null);
 const trigger=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{
  if(!open)return;
  const down=(e:PointerEvent)=>{if(wrap.current&&!wrap.current.contains(e.target as Node))setOpen(false);};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('pointerdown',down);
  document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('pointerdown',down);document.removeEventListener('keydown',key);};
 },[open]);
 return <div className="account-menu-wrap" ref={wrap}>
  <button type="button" ref={trigger} className="user-avatar" aria-haspopup="menu" aria-expanded={open} aria-label={unread>0?t(`إعدادات الحساب، ${unread} غير مقروءة`,`Account settings, ${unread} unread`):t('إعدادات الحساب','Account settings')} onClick={()=>setOpen(v=>!v)}><BrandImage src={shown} label={initial} imgClassName="user-avatar-photo"/>{unread>0&&<span className="user-avatar-badge" aria-hidden="true">{unread>99?'99+':unread}</span>}</button>
  {open&&<div className="account-menu" role="menu">
   {onNotifications&&<button type="button" role="menuitem" className="account-menu-item notifications-item" title={t('الإشعارات','Notifications')} onClick={()=>{setOpen(false);onNotifications();}}><Bell size={16}/><span className="account-menu-item-text">{t('الإشعارات','Notifications')}</span>{unread>0&&<span className="account-menu-count">{unread>99?'99+':unread}</span>}</button>}
   <button type="button" role="menuitem" className="account-menu-item" title={t('إعدادات الحساب','Account settings')} onClick={()=>{setOpen(false);onSettings();}}><Settings size={16}/><span className="account-menu-item-text">{t('إعدادات الحساب','Account settings')}</span></button>
   {onChangePin&&<button type="button" role="menuitem" className="account-menu-item" title={t('تغيير الرقم السري','Change password')} onClick={()=>{setOpen(false);onChangePin(trigger.current);}}><KeyRound size={16}/><span className="account-menu-item-text">{t('تغيير الرقم السري','Change password')}</span></button>}
   {biometric&&<div className="account-menu-biometric">{biometric}</div>}
   <button type="button" role="menuitem" className="account-menu-item signout-item" title={t('تسجيل الخروج','Sign out')} onClick={()=>{setOpen(false);onSignOut();}}><LogOut size={16}/><span className="account-menu-item-text">{t('تسجيل الخروج','Sign out')}</span></button>
  </div>}
 </div>;
}
