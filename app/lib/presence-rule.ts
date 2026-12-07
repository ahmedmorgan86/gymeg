/**
 * The ONE rule for "is this member present in the club right now".
 * A member is present when their latest started visit has no check-out and began less than the club's
 * auto-exit window ago (settings.reception.autoExitMinutes, default 120). Every surface (manager app,
 * Members app, presence API, exports, reports) must call this instead of re-deriving the rule.
 */
export type PresenceVisit={at:string;activeAt?:string|null;leftAt?:unknown};
export const DEFAULT_AUTO_EXIT_MINUTES=120;
export function visitClock(visit:PresenceVisit){return visit.activeAt??visit.at;}
export function visitStillPresent(visit:PresenceVisit,stamp:number,autoExitMinutes:number){
 const start=Date.parse(visitClock(visit));
 return !visit.leftAt&&Number.isFinite(start)&&start<=stamp&&stamp-start<autoExitMinutes*60000;
}

export type PresenceState<V extends PresenceVisit&{member:string;branch:string}>={members:{id:string;branch:string;archived?:boolean}[];visits:V[]};
/** The latest started visit per member that is still open and inside the auto-exit window. */
export function latestPresentVisits<V extends PresenceVisit&{member:string;branch:string}>(state:PresenceState<V>,branch:string,now:string,autoExitMinutes:number):V[]{
 const stamp=Date.parse(now),latest=new Map<string,V>();
 for(const visit of state.visits){if(visit.branch!==branch)continue;const clock=Date.parse(visitClock(visit));if(!(clock<=stamp))continue;const previous=latest.get(visit.member);if(!previous||clock>Date.parse(visitClock(previous)))latest.set(visit.member,visit);}
 return [...latest.values()].filter(v=>visitStillPresent(v,stamp,autoExitMinutes));
}
/** Members present in a branch. Demo/test entries count (a checked-in person is there); archived members never do. */
export function presentMemberIds<V extends PresenceVisit&{member:string;branch:string}>(state:PresenceState<V>,branch:string,now:string,autoExitMinutes:number){
 const present=new Set(latestPresentVisits(state,branch,now,autoExitMinutes).map(v=>v.member));
 return new Set(state.members.filter(m=>m.branch===branch&&!m.archived&&present.has(m.id)).map(m=>m.id));
}
