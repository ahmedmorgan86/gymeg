import {receptionPolicy} from './member-console.ts';
import type {GymState,Visit} from './domain.ts';
import {latestPresentVisits,presentMemberIds} from './presence-rule.ts';

/** Visits store previous completed sessions plus the current/last session. */
export function visitTiming(visit:Visit,now:string,maxMinutes=120){
 const MAX_OPEN_MS=maxMinutes*60000;const currentStart=visit.activeAt??visit.at,stamp=Date.parse(now);
 const elapsed=(start:number,end:number)=>Number.isFinite(start)&&Number.isFinite(end)?Math.max(0,end-start):0;
 const previous=(visit.sessions??[]).reduce((sum,s)=>sum+elapsed(Date.parse(s.at),Date.parse(s.leftAt)),0);
 const end=visit.leftAt?Date.parse(visit.leftAt):Math.min(stamp,Date.parse(currentStart)+MAX_OPEN_MS);
 return{arrival:visit.at,currentArrival:currentStart,departure:visit.leftAt??null,expired:!visit.leftAt&&stamp-Date.parse(currentStart)>=MAX_OPEN_MS,durationMs:previous+elapsed(Date.parse(currentStart),end)};
}
export type VisitRecordState='inside'|'checkedOut'|'expired';
export function visitRecordState(timing:{departure?:string|null;expired?:boolean},exitType?:string):VisitRecordState{
 if(exitType==='automatic')return 'expired';
 return timing.departure?'checkedOut':timing.expired?'expired':'inside';
}
export function currentAttendance(state:GymState,branch:string,now:string){
 const minutes=receptionPolicy(state).autoExitMinutes,members=new Map(state.members.filter(m=>m.branch===branch&&!m.archived).map(m=>[m.id,m])),present=presentMemberIds(state,branch,now,minutes);
 return latestPresentVisits(state,branch,now,minutes).filter(v=>present.has(v.member)).sort((a,b)=>(b.activeAt??b.at).localeCompare(a.activeAt??a.at)).map(visit=>({visit,member:members.get(visit.member)!,timing:visitTiming(visit,now,minutes)}));
}
import {arabicCount,arabicForms} from './arabic-count.ts';
export type PresenceCheck={scope:string;checkedAt:number;asOf:string;connected:boolean};
export function resolveAttendanceNow(owner:string,branch:string,check:PresenceCheck|null,elapsedTick:number,fallbackServerNow?:number,fallbackCheckedAt?:number){
 const scoped=check?.scope===owner+'|'+branch?check:null;
 const server=scoped?Date.parse(scoped.asOf):NaN;
 const anchorServer=Number.isFinite(server)?server:fallbackServerNow;
 const anchorAt=Number.isFinite(server)?scoped!.checkedAt:(fallbackCheckedAt??elapsedTick);
 const stamp=typeof anchorServer==='number'&&Number.isFinite(anchorServer)?anchorServer+Math.max(0,elapsedTick-anchorAt):Date.now();
 return new Date(stamp).toISOString();
}
export function durationLabel(milliseconds:number,ar:boolean){const minutes=Math.floor(Math.max(0,milliseconds)/60000),hours=Math.floor(minutes/60);return hours?(ar?`${hours} س ${minutes%60} د`:`${hours}h ${minutes%60}m`):(ar?arabicCount(minutes,arabicForms.minute):`${minutes} min`);}
