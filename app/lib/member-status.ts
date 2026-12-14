/**
 * The minute poll's answer, computed in one place.
 *
 * The full portal view and the narrow status read both build the six values a member's
 * app needs between actions here, so the two paths cannot drift apart: whatever a full
 * load would show, the light poll shows too.
 */
export type StatusMessage={side:string;at:string};
export type StatusClass={title:string;at:string;cancelled?:boolean};
export type StatusInputs={
  seenAt?:string;
  messages?:StatusMessage[];
  classes?:StatusClass[];
  occupancyAsOf?:string;
  occupancy?:number;
  autoExitMinutes?:number;
  membership?:{issue?:unknown;credit?:unknown;outstanding?:unknown;plan?:unknown};
};
export function portalStatus(body:StatusInputs){
  const seen=String(body.seenAt??''),seenAt=seen?Date.parse(seen):0;
  const unread=(body.messages??[]).filter(m=>m.side==='staff'&&Date.parse(m.at)>seenAt).length;
  const now=Date.parse(body.occupancyAsOf??new Date().toISOString());
  const next=(body.classes??[]).filter(c=>!c.cancelled&&Date.parse(c.at)>=now).sort((a,b)=>a.at.localeCompare(b.at))[0]??null;
  const membership=body.membership??{};
  return {status:1 as const,asOf:body.occupancyAsOf,occupancy:body.occupancy,autoExitMinutes:body.autoExitMinutes,seenAt:seen,unread,
    issue:membership.issue??null,credit:membership.credit??null,outstanding:membership.outstanding??null,plan:membership.plan??null,
    nextClass:next?{title:next.title,at:next.at}:null};
}
