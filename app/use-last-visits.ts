"use client";
// OFF (default): manualWhatsAppDue keeps scanning the packet's visits. ON (NEXT_PUBLIC_GYMOS_LAST_VISITS=1): latest visit day <= today per member of the branch from the server,
// used only when fetched for THIS state object, owner, branch and day; null otherwise (caller keeps the packet expression).
import {useCallback,useEffect,useState} from 'react';
import {REFETCH_DEBOUNCE_MS,LAZY_STRICT} from './use-attendance';
import type {GymState} from './lib/domain';
export const LAST_VISITS_ON=process.env.NEXT_PUBLIC_GYMOS_LAST_VISITS!=='0';
type Got={owner:string;branch:string;today:string;forState:GymState;last:Map<string,string>;days:Map<string,string[]>};
export function chooseLastVisits(on:boolean,got:Got|null,state:GymState,owner:string,branch:string,today:string):Map<string,string>|null{
  return on&&got&&got.owner===owner&&got.branch===branch&&got.today===today&&got.forState===state?got.last:null;
}
/** The same answer, widened: each member's visit days for the consistency strip. */
export function chooseVisitDays(on:boolean,got:Got|null,state:GymState,owner:string,branch:string,today:string):Map<string,string[]>|null{
  return on&&got&&got.owner===owner&&got.branch===branch&&got.today===today&&got.forState===state?got.days:null;
}
export {LAZY_STRICT};
/** `failed`: the last read for this state failed or was unavailable. Callers show a visible retry notice (and with LAZY_STRICT stop using the packet expression). */
export function useLastVisits(state:GymState,owner:string|undefined,branch:string,today:string,enabled=true):{last:Map<string,string>|null;days:Map<string,string[]>|null;failed:boolean;retry:()=>void}{
  const [got,setGot]=useState<Got|null>(null),[failedFor,setFailedFor]=useState<GymState|null>(null),[bump,setBump]=useState(0);
  const retry=useCallback(()=>setBump(n=>n+1),[]);
  useEffect(()=>{
    if(!LAST_VISITS_ON||!owner||!enabled)return;let live=true;
    // The packet hands the workspace a new state object on every poll and after every write, so
    // this effect re-runs about once a minute. Aborting the in-flight read on each re-run made the
    // browser log net::ERR_ABORTED for /api/workspace/last-visits every time (24 Dec review); the
    // read is a small one, so it is allowed to finish and its answer is dropped when it is stale.
    const timer=setTimeout(()=>{(async()=>{try{
      const r=await fetch('/api/workspace/last-visits?branch='+encodeURIComponent(branch)+'&today='+today,{headers:{'X-GymOS-Tenant':owner},cache:'no-store'});
      if(!live)return;
      const d=r.ok?await r.json() as {status?:string;last?:Record<string,string>;days?:Record<string,string[]>}:null;
      if(!live)return;
      if(d&&d.status==='ok'&&d.last&&typeof d.last==='object'){setGot({owner,branch,today,forState:state,last:new Map(Object.entries(d.last)),days:new Map(Object.entries(d.days??{}))});setFailedFor(null);}else{setGot(null);setFailedFor(state);}
    }catch{if(live){setGot(null);setFailedFor(state);}}})();},bump?0:REFETCH_DEBOUNCE_MS);
    return()=>{live=false;clearTimeout(timer);};
  },[owner,branch,today,state,bump,enabled]);
  return{last:enabled?chooseLastVisits(LAST_VISITS_ON,got,state,owner??'',branch,today):null,days:enabled?chooseVisitDays(LAST_VISITS_ON,got,state,owner??'',branch,today):null,failed:LAST_VISITS_ON&&enabled&&failedFor!==null&&failedFor===state,retry};
}
