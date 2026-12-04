"use client";
import {useEffect} from 'react';
// Public pages only. Loads GSAP after idle, and only on a capable desktop. Everything else keeps the static page.
export default function PublicFx(){
 useEffect(()=>{
  const nav=navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string};deviceMemory?:number};
  const slow=nav.connection?.saveData||['slow-2g','2g','3g'].includes(nav.connection?.effectiveType||'');
  const weak=(nav.deviceMemory??8)<4||(nav.hardwareConcurrency??8)<4;
  if(slow||weak||matchMedia('(prefers-reduced-motion: reduce), (max-width: 1023px), (pointer: coarse)').matches)return;
  let stop=()=>{};let dead=false;
  const start=()=>{import('./public-fx-run').then(m=>{if(!dead)stop=m.runPublicFx();}).catch(()=>{});};
  const idle='requestIdleCallback' in window;
  const id=idle?window.requestIdleCallback(start,{timeout:2500}):window.setTimeout(start,1200);
  return()=>{dead=true;stop();if(idle)window.cancelIdleCallback(id);else clearTimeout(id);};
 },[]);
 return null;
}
