'use client';
import {useEffect,useState} from 'react';

const CHECK_MS=5*60_000;

// A deploy replaces the served build. An open tab or an installed app can keep
// running the old one, so compare the build stamp and offer a reload.
export default function UpdatePrompt(){
 const [stale,setStale]=useState(false);
 useEffect(()=>{
  let initial:string|null=null;
  let stopped=false;
  const check=async()=>{
   try{
    const response=await fetch('/api/version',{cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json() as {build?:unknown};
    const build=typeof data.build==='string'?data.build:'';
    if(!build)return;
    if(initial===null){initial=build;return;}
    if(!stopped&&build!==initial)setStale(true);
   }catch{}
  };
  void check();
  const timer=setInterval(()=>{void check();},CHECK_MS);
  const onVisible=()=>{if(document.visibilityState==='visible')void check();};
  document.addEventListener('visibilitychange',onVisible);
  return()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
 },[]);
 if(!stale)return null;
 return <div role="status" dir="rtl" style={{position:'fixed',insetInline:'16px',bottom:'16px',zIndex:80,display:'flex',gap:'12px',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',padding:'12px 16px',borderRadius:'14px',background:'#1a1d25',color:'#eef1f5',border:'1px solid #ffffff30',boxShadow:'0 12px 30px rgba(0,0,0,.35)',fontSize:'15px'}}>
  <span>تم تحديث GymEG — أعد التحميل للحصول على أحدث نسخة.<span dir="ltr"> A new version is available.</span></span>
  <button type="button" onClick={()=>location.reload()} style={{font:'inherit',fontWeight:800,border:0,borderRadius:'10px',padding:'8px 16px',color:'#fff',background:'#7653d6',cursor:'pointer'}}>تحديث / Reload</button>
 </div>;
}
