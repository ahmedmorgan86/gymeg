import type {Member} from './domain';
export type MembershipPeriod={quotaMode?:'days'|'sessions';createdAt?:string;id:string;plan:string|null;start:string;end:string;visits:number|null;cancelled?:boolean;originalEnd?:string;invoice?:string};
export function membershipPeriods(member:Member):MembershipPeriod[]{return member.membershipPeriods??(member.contract?[{...member.contract,end:member.expires}]:[]);}
// What a member's membership is shown, and told, to end on: the period they are in
// now, else the stored end. `member.expires` alone is the last *booked* period, so a
// member who renewed early reads as ending later than they actually do.
export function displayExpiry(member:Member,on:string){return membershipPeriod(member,on)?.end??member.expires;}
// The end of the last period the member has booked, cancelled ones left out. `member.expires` is
// meant to hold exactly this (syncMembership writes it), but a reader that needs the rule rather
// than the field takes it from here, so a period written without a sync cannot make the two disagree.
export function bookedExpiry(member:Member):string{const periods=membershipPeriods(member).filter(p=>!p.cancelled);return periods.reduce((end,p)=>p.end>end?p.end:end,periods[0]?.end??member.expires);}
export function membershipPeriod(member:Member,on:string){return membershipPeriods(member).find(p=>!p.cancelled&&p.start<=on&&p.end>=on)??null;}
export function syncMembership(member:Member,on:string){const periods=member.membershipPeriods;if(!periods?.length)return;const valid=periods.filter(p=>!p.cancelled);if(!valid.length)throw Error('membership has no valid term');member.expires=valid.reduce((end,p)=>p.end>end?p.end:end,valid[0].end);const current=membershipPeriod(member,on);if(current?.plan)member.contract={id:current.id,plan:current.plan,start:current.start,visits:current.visits};else delete member.contract;}
export function shiftMembership(member:Member,on:string,delta:number,add:(day:string,n:number)=>string){if(!member.membershipPeriods&&!member.contract){member.expires=add(member.expires,delta);return;}member.membershipPeriods=membershipPeriods(member).map(p=>({...p}));const active=membershipPeriod(member,on);if(!active)throw Error('membership period missing');for(const period of member.membershipPeriods){if(period.cancelled)continue;if(period.id===active.id)period.end=add(period.end,delta);else if(period.start>active.start){period.start=add(period.start,delta);period.end=add(period.end,delta);}}syncMembership(member,on);}

/**
 * One answer to "when does this membership end", for every surface that shows it.
 *
 * Two dates exist for a member who has already booked their next term: the end of the term they
 * are in (which is what decides whether they can come in today) and the last booked end (which is
 * what a renewal starts after). The gym's card read the first, the member app and the renewal
 * engine read the second, and the same field therefore showed two dates on two screens - 16/01/2027
 * beside 17/03/2027 for member 20261218-0001 (22 December 2026).
 *
 * This summary keeps both, names them, and adds the list of terms the member actually has, so a
 * screen never has to choose which one "expires" means.
 */
export type MembershipTerm = {id?: string; start: string; end: string; state: 'current' | 'scheduled' | 'ended' | 'cancelled'};
export type MembershipSummary = {
  currentEnd: string;
  renewedTo: string | null;
  daysLeft: number;
  terms: MembershipTerm[];
};

const dayMs = 86400000;
const daysBetween = (from: string, to: string) => {
  const a = Date.parse(from + 'T00:00:00Z');
  const b = Date.parse(to + 'T00:00:00Z');
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / dayMs) : 0;
};

export function membershipSummary(member: Member, on: string): MembershipSummary {
  const current = membershipPeriod(member, on);
  const currentEnd = current?.end ?? member.expires;
  const all = membershipPeriods(member);
  const terms: MembershipTerm[] = all
    .map((p) => ({
      id: p.id,
      start: p.start,
      end: p.end,
      state: (p.cancelled ? 'cancelled' : p.end < on ? 'ended' : p.start > on ? 'scheduled' : 'current') as MembershipTerm['state'],
    }))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const later = terms.filter((t) => t.state !== 'cancelled' && t.end > currentEnd).map((t) => t.end);
  const renewedTo = later.length ? later.reduce((max, end) => (end > max ? end : max), later[0]) : null;
  return {currentEnd, renewedTo, daysLeft: Math.max(0, daysBetween(on, currentEnd)), terms};
}
