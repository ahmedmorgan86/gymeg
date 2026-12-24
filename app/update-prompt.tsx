'use client';
import {useEffect,useState} from 'react';
import {readLiveBuild,reloadIfBuildChanged} from './lib/build-guard';

const CHECK_MS=5*60_000;

// A deploy replaces the served build. An open tab or an installed app can keep running the old
// one, so compare the build stamp and offer a reload.
//
// The first comparison is the one that matters: a document that was served by a build the server
// no longer has is reloaded once, straight away, before the visitor touches anything. That is the
// tab React logged #419 from on 22 December - it had the previous build's chunks and RSC tree, and
// the boundary that carries the page could not finish. Later changes still offer the banner: a
// manager in the middle of an invoice is not reloaded under his hands.
// Ask the worker for a new version and wait (briefly) for it, so the reload that follows is on the
// build the server published. Returns when the worker is ready or after 3s, whichever comes first.
async function refreshWorker(){
 try{
  const reg=await navigator.serviceWorker?.getRegistration();
  if(!reg)return;
  const found=new Promise<void>(resolve=>{
   const done=()=>resolve();
   setTimeout(done,3000);
   reg.addEventListener('updatefound',()=>{
    const next=reg.installing;
    if(!next)return done();
    next.addEventListener('statechange',()=>{if(next.state==='installed'||next.state==='activated')done();});
   },{once:true});
  });
  await reg.update().catch(()=>{});
  await found;
 }catch{/* no worker: the reload is still the way out */}
}

export default function UpdatePrompt({servedBuild}:{servedBuild?:string}){
 const [stale,setStale]=useState(false);
 useEffect(()=>{
  let initial:string|null=null;
  let armed=false;
  let stopped=false;
  const check=async()=>{
   try{
    const live=await readLiveBuild();
    if(!live)return; // no answer from the server: never act on it
    if(!armed){
     armed=true;
     const result=await reloadIfBuildChanged(servedBuild,{live,beforeReload:refreshWorker});
     if(result.status==='reloaded')return;
     initial=live;
     return;
    }
    if(!stopped&&live!==initial)setStale(true);
   }catch{}
  };
  // The first check waits for the app's own boot request: on 24 December /api/version took 5.9s and
  // the workspace request never left the browser, so the build check is off the critical path.
  const first=setTimeout(()=>{void check();},1500);
  const timer=setInterval(()=>{void check();},CHECK_MS);
  const onVisible=()=>{if(document.visibilityState==='visible')void check();};
  document.addEventListener('visibilitychange',onVisible);
  return()=>{stopped=true;clearTimeout(first);clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
 },[servedBuild]);
 if(!stale)return null;
 return <div role="status" dir="rtl" style={{position:'fixed',insetInline:'16px',bottom:'16px',zIndex:80,display:'flex',gap:'12px',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',padding:'12px 16px',borderRadius:'14px',background:'#1a1d25',color:'#eef1f5',border:'1px solid #ffffff30',boxShadow:'0 12px 30px rgba(0,0,0,.35)',fontSize:'15px'}}>
  <span>تم تحديث GymEG — أعد التحميل للحصول على أحدث نسخة.<span dir="ltr"> A new version is available.</span></span>
  <button type="button" onClick={()=>location.reload()} style={{font:'inherit',fontWeight:800,border:0,borderRadius:'10px',padding:'8px 16px',color:'#fff',background:'#7653d6',cursor:'pointer'}}>تحديث / Reload</button>
 </div>;
}
