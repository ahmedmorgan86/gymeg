"use client";
import {useCallback,useEffect,useState} from 'react';
// OFF (default): the check-in profile popup keeps comparing the packet's visits (checkinProfile). ON (NEXT_PUBLIC_GYMOS_OPEN_VISITS=1): setPacket also asks the server for the branch's open visits
// and compares them with the previous read of the same owner and branch (same selection rule). null = no usable answer (the packet comparison stays the only source).
export const OPEN_ON=process.env.NEXT_PUBLIC_GYMOS_OPEN_VISITS==='1';
export type OpenVisit={id:string;member:string;at:string;activeAt?:string};
export async function fetchPresentVisits(owner:string,branch:string):Promise<OpenVisit[]|null>{
  try{
    const r=await fetch('/api/workspace/present-visits?branch='+encodeURIComponent(branch),{headers:{'X-GymOS-Tenant':owner},cache:'no-store'});
    const d=r.ok?await r.json() as {status?:string;present?:OpenVisit[]}:null;
    return d&&d.status==='ok'&&Array.isArray(d.present)?d.present:null;
  }catch{return null;}
}
/** 'unsupported' = the server says this club's storage layout has no open-visit read (501). That is not a failure: the packet comparison stays the only source and no error is shown. */
export async function fetchOpenVisits(owner:string,branch:string):Promise<OpenVisit[]|null|'unsupported'>{
  try{
    const r=await fetch('/api/workspace/open-visits?branch='+encodeURIComponent(branch),{headers:{'X-GymOS-Tenant':owner},cache:'no-store'});
    if(r.status===501)return 'unsupported';
    const d=r.ok?await r.json() as {status?:string;open?:OpenVisit[]}:null;
    return d&&d.status==='ok'&&Array.isArray(d.open)?d.open:null;
  }catch{return null;}
}

/** "Currently present" list on the Reception tab. OFF (default): the caller keeps presentVisits() over the packet. ON (NEXT_PUBLIC_GYMOS_OPEN_VISITS=1): the branch's present visits from the server (/api/workspace/present-visits), refetched when the packet revision changes.
 * rows=null means no usable answer; `failed` is true after a failed read. The caller decides between the packet fallback and a retry message (strict mode, where the packet has no visits). */
export function usePresentOpen(active:boolean,owner:string|undefined,branch:string,revision:number|string|null|undefined):{rows:OpenVisit[]|null;failed:boolean;retry:()=>void}{
  const [got,setGot]=useState<{key:string;rows:OpenVisit[]}|null>(null),[failedKey,setFailedKey]=useState<string|null>(null),[n,setN]=useState(0);
  const key=(owner??'')+'|'+branch+'|'+String(revision??'');
  useEffect(()=>{
    if(!OPEN_ON||!active||!owner||!branch)return;
    let live=true;
    fetchPresentVisits(owner,branch).then(rows=>{if(!live)return;if(rows){setGot({key,rows});setFailedKey(null);}else setFailedKey(key);});
    return()=>{live=false;};
  },[active,owner,branch,key,n]);
  const retry=useCallback(()=>{setFailedKey(null);setN(x=>x+1);},[]);
  return{rows:OPEN_ON&&active&&got&&got.key.startsWith((owner??'')+'|'+branch+'|')?got.rows:null,failed:OPEN_ON&&active&&failedKey===key,retry};
}
