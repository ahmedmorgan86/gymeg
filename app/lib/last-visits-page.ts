// Bounded read for the manual WhatsApp reminders: the latest visit day <= today of each member of one branch.
// Legacy (manualWhatsAppDue): for (v of visits) if (v.branch===branch && v.day<=today && v.day>(last.get(v.member)??'')) last.set(v.member,v.day)  (JS code-unit string compare).
// Here: for each member of the branch, an index probe for the newest canonical day <= today (COLLATE "C" = code-unit order for ASCII). Cost O(members x log visits), transfer O(members).
// Not exact => 'unavailable' (the caller keeps the packet expression): any visit of the branch with a non-canonical day or `at` (the same irregular partial index the attendance page probes),
// (a member whose visits use a non-string `member` value matches no probe and is never read by the caller).
import {boundedRead,indexProbe} from './bounded-read.ts';
import {readOwnerVersion} from './member-summary-store.ts';
import type {Scope} from './member-console-source.ts';
// `days` carries the member's visit days for the strip: the same probe, widened from one row to
// the last DAYS_PER_MEMBER days, so the console draws eight weeks of consistency from the request
// it already makes instead of a second read per member (19 December 2026).
export const DAYS_PER_MEMBER=60;
export type LastVisits={status:'ok';version:string;last:Record<string,string>;days:Record<string,string[]>}|{status:'stale'}|{status:'unavailable';reason?:string};
export async function readLastVisits(scope:Scope,q:{owner:string;branch:string;today:string}):Promise<LastVisits>{
  if(!q.branch||q.branch.length>200||!/^\d{4}-\d\d-\d\d$/.test(q.today))throw new RangeError('invalid');
  return scope(q.owner,c=>boundedRead(c,q.owner,'lastvisits\u0000'+q.branch+'\u0000'+q.today,async()=>{
    const ver=await readOwnerVersion(c,q.owner);if(ver===null)return{status:'unavailable',reason:'no-version'} as const;
    // Plain-column guards (030000 visit_odd / 020000 demand_member_hash): JSON extraction is not leakproof, so payload predicates would be RLS filters over the whole branch. The predicates are repeated verbatim for the partial indexes.
    const odd=(await indexProbe(c,()=>c.query(`SELECT EXISTS(SELECT 1 FROM gymos.gym_entities WHERE owner_id=$1 AND branch=$2 AND visit_odd) AS x`,[q.owner,q.branch]))).rows[0] as {x:boolean};
    if(odd.x)return{status:'unavailable',reason:'non-canonical-visit'} as const;
    // a non-string `member` would coerce to text in ->> and change the legacy Map keys; the partial index below is empty in normal clubs
    const mem=(await indexProbe(c,()=>c.query(`SELECT EXISTS(SELECT 1 FROM gymos.gym_entities WHERE owner_id=$1 AND collection='visits' AND branch=$2 AND demand_member_hash IS NULL) AS x`,[q.owner,q.branch]))).rows[0] as {x:boolean};
    if(mem.x)return{status:'unavailable',reason:'non-string-member'} as const;
    // One probe per member of the branch (the only groups the caller reads). Member key: md5 column (index key size) AND exact equality; day: strict C-collated column, predicate repeated.
    const rows=(await c.query(`SELECT m.entity_id AS m,l.d AS d FROM gymos.gym_entities m CROSS JOIN LATERAL (SELECT v.demand_visit_day AS d FROM gymos.gym_entities v WHERE v.owner_id=m.owner_id AND v.collection='visits' AND v.branch=$2 AND v.demand_member_hash=md5(m.entity_id) AND v.payload->>'member'=m.entity_id AND v.demand_visit_day IS NOT NULL AND v.demand_visit_day <= ($3::text COLLATE "C") ORDER BY v.demand_visit_day DESC LIMIT 60) l WHERE m.owner_id=$1 AND m.collection='members' AND m.branch=$2`,[q.owner,q.branch,q.today])).rows as {m:string;d:string}[];
    if((await readOwnerVersion(c,q.owner))!==ver)return{status:'stale'} as const;
    // Rows arrive newest first per member, so the first day is the last visit; taking the map
    // straight from every row would leave the OLDEST day as `last` once a member has more than
    // one row (the widened probe returns up to 60).
    const days:Record<string,string[]>={};
    for(const r of rows){(days[r.m!]??=[]).push(r.d);}
    const last=Object.fromEntries(Object.entries(days).map(([m,ds])=>[m,ds[0]]));
    return{status:'ok',version:ver,last,days} as const;
  },o=>o.status==='ok'));
}
