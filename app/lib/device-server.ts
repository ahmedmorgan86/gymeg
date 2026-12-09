import {readSpaceForWrite} from './server-workspace';
import {persistSpace} from './entity-store';
import {ingestDeviceEvent} from './device-bridge';
import type {GymState} from './domain';
/** Shared by the signed webhook and the push endpoint. The device record in the club state (enabled flag, branch, person mappings) is always the authority. */
export async function deviceBranch(owner:string,device:string){
 const current=await readSpaceForWrite(owner);const d=current.state.engagement?.devices.find(x=>x.id===device&&x.enabled);
 return{current,branch:d?.branch??null};
}
export async function applyDeviceEvents(owner:string,device:string,events:Array<{eventId:string;personId:string;direction:'in'|'out'}>,now=new Date().toISOString()){
 const {current,branch}=await deviceBranch(owner,device);if(!branch)return{status:'disabled' as const,applied:0,ignored:events.length};
 let state:GymState=current.state,applied=0,ignored=0;
 for(const ev of events){try{const r=ingestDeviceEvent(state,branch,device,{...ev,at:now},now,()=>crypto.randomUUID());state=r.state;if(!r.duplicate)applied++;else ignored++;}catch{ignored++;}}
 if(applied>0&&!await persistSpace(owner,current,state))return{status:'conflict' as const,applied:0,ignored};
 return{status:'ok' as const,applied,ignored};
}
