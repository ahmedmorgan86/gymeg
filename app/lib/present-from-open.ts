import {visitStillPresent} from './presence-rule.ts';
export type PresentRow={id:string;member:string;at:string;activeAt?:string|null;leftAt?:unknown};
export type PresentVisit={id:string;member:string;at:string;activeAt?:string};
/**
 * Exactly presentVisits() (member-view.ts) over a list of visits that holds, for each member of interest, ALL of that member's visits in the branch:
 * ignore visits that start after `now`, keep the newest per member by activeAt??at (first one wins a tie, like the original), then visitStillPresent with the club's auto-exit minutes.
 * Used by the server read, which loads every visit only of the members that have an open visit, never the whole club.
 */
export function presentFromRows(rows:PresentRow[],now:string,autoExitMinutes:number):PresentRow[]{
  const stamp=Date.parse(now),latest=new Map<string,PresentRow>();
  for(const v of rows){if(Date.parse(v.activeAt??v.at)>stamp)continue;const p=latest.get(v.member);if(!p||Date.parse(v.activeAt??v.at)>Date.parse(p.activeAt??p.at))latest.set(v.member,v);}
  return [...latest.values()].filter(v=>visitStillPresent(v,stamp,autoExitMinutes));
}
/** Client re-filter of the server's present list against the browser clock (a visit can cross the auto-exit limit between two reads). Never adds a visit. */
export function stillPresent(list:PresentVisit[],now:string,autoExitMinutes:number):PresentVisit[]{
  const stamp=Date.parse(now);return list.filter(v=>visitStillPresent(v,stamp,autoExitMinutes));
}
