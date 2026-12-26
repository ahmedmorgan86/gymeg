"use client";
// Present, this-month and last-month visits from the server, for a client whose packet omits
// `visits`. Same shape as use-today-visits: a read is used only when it was fetched for THIS state
// object, owner, branch and day; otherwise the caller keeps its own value.
import {useCallback,useEffect,useState} from 'react';
import type {GymState} from './lib/domain';
import type {VisitCounts} from './lib/visit-counts';
export const VISIT_COUNTS_ON=process.env.NEXT_PUBLIC_GYMOS_VISIT_COUNTS!=='0';
export const REFETCH_DEBOUNCE_MS=400;
type Got={owner:string;branch:string;today:string;forState:GymState;data:VisitCounts};
export function chooseVisitCounts(on:boolean,got:Got|null,state:GymState,owner:string,branch:string,today:string):VisitCounts|null{
  return on&&got&&got.owner===owner&&got.branch===branch&&got.today===today&&got.forState===state?got.data:null;
}
/** `failed`: the last read for this state failed, so a caller shows «—» rather than a zero it made up. */
export function useVisitCounts(state:GymState,owner:string|undefined,branch:string,today:string):{data:VisitCounts|null;failed:boolean;retry:()=>void}{
  const [got,setGot]=useState<Got|null>(null),[failedFor,setFailedFor]=useState<GymState|null>(null),[bump,setBump]=useState(0);
  const retry=useCallback(()=>setBump(n=>n+1),[]);
  useEffect(()=>{
    if(!VISIT_COUNTS_ON||!owner)return;const ac=new AbortController();
    const timer=setTimeout(()=>{(async()=>{try{
      const r=await fetch('/api/workspace/visit-counts?branch='+encodeURIComponent(branch)+'&today='+encodeURIComponent(today),{headers:{'X-GymOS-Tenant':owner},signal:ac.signal,cache:'no-store'});
      const d=r.ok?await r.json() as {status?:string}&Partial<VisitCounts>:null;
      if(d&&d.status==='ok'&&typeof d.presentCount==='number'&&typeof d.monthVisits==='number'&&typeof d.prevMonthVisits==='number'){
        setGot({owner,branch,today,forState:state,data:{presentCount:d.presentCount,monthVisits:d.monthVisits,prevMonthVisits:d.prevMonthVisits}});setFailedFor(null);
      }else{setGot(null);setFailedFor(state);}
    }catch{if(!ac.signal.aborted){setGot(null);setFailedFor(state);}}})();},bump?0:REFETCH_DEBOUNCE_MS);
    return()=>{clearTimeout(timer);ac.abort();};
  },[owner,branch,today,state,bump]);
  return{data:chooseVisitCounts(VISIT_COUNTS_ON,got,state,owner??'',branch,today),failed:VISIT_COUNTS_ON&&failedFor!==null&&failedFor===state,retry};
}
