// Bounded read for the Reception "Currently present" list: the branch's present visits (same rule as presentVisits() over the full state).
// Loads the open visits (readOpenVisits, same exactness guards), then ALL visits of only those members in the branch, so a later closed visit correctly removes an older open one.
// More than PRESENT_ROW_CAP rows, or any 'unavailable'/'stale' open read, answers unavailable/stale and the caller keeps the packet comparison.
import {boundedRead} from './bounded-read.ts';
import {readOwnerVersion} from './member-summary-store.ts';
import {readOpenVisits} from './open-visits-page.ts';
import {presentFromRows,type PresentRow,type PresentVisit} from './present-from-open.ts';
import type {Scope} from './member-console-source.ts';
export const PRESENT_ROW_CAP=20000;
export type PresentVisits={status:'ok';version:string;present:PresentVisit[]}|{status:'stale'}|{status:'unavailable';reason?:string};
export async function readPresentVisits(scope:Scope,q:{owner:string;branch:string;now:string;autoExitMinutes:number}):Promise<PresentVisits>{
  if(!q.branch||q.branch.length>200||!Number.isFinite(Date.parse(q.now)))throw new RangeError('invalid');
  const open=await readOpenVisits(scope,{owner:q.owner,branch:q.branch});
  if(open.status!=='ok')return open;
  const members=[...new Set(open.open.map(v=>v.member))];
  if(!members.length)return{status:'ok',version:open.version,present:[]};
  return scope(q.owner,c=>boundedRead(c,q.owner,'present\u0000'+q.branch+'\u0000'+q.now,async()=>{
    const rows=(await c.query(`SELECT payload FROM gymos.gym_entities WHERE owner_id=$1 AND collection='visits' AND branch=$2 AND payload->>'member'=ANY($3::text[]) ORDER BY position,entity_id LIMIT ${PRESENT_ROW_CAP+1}`,[q.owner,q.branch,members])).rows as {payload:PresentRow}[];
    if(rows.length>PRESENT_ROW_CAP)return{status:'unavailable',reason:'too-many'} as const;
    const all=rows.map(r=>r.payload);
    if(all.some(v=>typeof v?.id!=='string'||typeof v.member!=='string'||typeof v.at!=='string'||Number.isNaN(Date.parse(v.activeAt??v.at))))return{status:'unavailable',reason:'odd-shape'} as const;
    if((await readOwnerVersion(c,q.owner))!==open.version)return{status:'stale'} as const;
    const present=presentFromRows(all,q.now,q.autoExitMinutes).map(v=>({id:v.id,member:v.member,at:v.at,...(typeof v.activeAt==='string'?{activeAt:v.activeAt}:{})}));
    return{status:'ok',version:open.version,present} as const;
  },()=>false));
}
