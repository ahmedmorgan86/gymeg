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
