"use client";
import dynamic from 'next/dynamic';
// The working app is large. It is its own chunk, so the public home and pricing pages never download it.
//
// A chunk that 404s during a rebuild used to leave the splash on screen for good: the import
// rejected, nothing caught it, and the page sat there until the manager reloaded by hand, which
// nobody knows to do. One reload fetches the new build. The flag stops a second failure from
// looping, so a genuinely broken build still shows its error instead of reloading forever.
const RELOAD_FLAG='gymos-chunk-reload';
const Workspace=dynamic(async()=>{
  try{
    const loaded=await import('./workspace');
    try{sessionStorage.removeItem(RELOAD_FLAG);}catch{}
    return loaded;
  }catch(error){
    try{
      if(sessionStorage.getItem(RELOAD_FLAG)!=='1'){sessionStorage.setItem(RELOAD_FLAG,'1');location.reload();}
      else sessionStorage.removeItem(RELOAD_FLAG);
    }catch{}
    throw error;
  }
});
export default function WorkspaceLazy({initialBrand}:{initialBrand?:import('./lib/brand-cookie').BrandCookie|null}){return <Workspace initialBrand={initialBrand}/>;}
