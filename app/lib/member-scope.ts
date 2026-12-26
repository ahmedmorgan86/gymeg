import {addDays,type GymState,type Member} from './domain.ts';
import {membershipIssue,outstanding} from './extensions.ts';

/**
 * One labelled source for every headline count (audit 2026-12-20, batch 1).
 *
 * The same club read as 9 / 14 / 17 / 22 / 32 members depending on the screen,
 * because each screen filtered by hand and none said which scope it meant.
 * Every screen now takes its members from here with the scope spelled out, and
 * shows `scopeLabel` next to the number, so two different numbers always carry
 * two different labels and the same label always means the same number.
 */
export type MemberScope={demo?:boolean;archived?:boolean};

/** The scope every "real club" figure uses unless a screen says otherwise. */
export const REAL_SCOPE:MemberScope={demo:false,archived:false};
// Archiving a member is not a waiver of their debt. Counts keep using REAL_SCOPE; a dues call site
// passes {...REAL_SCOPE, archived:true}, the rule full-report.ts already uses. A 500 EGP debt
// disappeared from the board on 25 December the moment its member was archived.

function inScope(m:Member,scope:MemberScope){
 return (scope.demo||!m.demo)&&(scope.archived||!m.archived);
}

/** Members of one branch in the given scope (demo/archived excluded unless asked). */
export function branchMembers(s:GymState,branch:string,scope:MemberScope=REAL_SCOPE):Member[]{
 return s.members.filter(m=>m.branch===branch&&inScope(m,scope));
}

/** Members of the whole club, every branch, in the given scope. */
export function clubMembers(s:GymState,scope:MemberScope=REAL_SCOPE):Member[]{
 return s.members.filter(m=>inScope(m,scope));
}

/** Small print that travels with a count: which branch, demo or not, archived or not. */
export function scopeLabel(ar:boolean,scope:MemberScope&{branchName?:string}):string{
 const where=scope.branchName??(ar?'كل الفروع':'All branches');
 const demo=scope.demo?(ar?'شامل التجريبي':'demo included'):(ar?'بدون التجريبي':'demo excluded');
 const archived=scope.archived?(ar?'شامل المؤرشف':'archived included'):(ar?'بدون المؤرشف':'archived excluded');
 return `${where} · ${demo} · ${archived}`;
}

/** The one "expiring soon" window every screen shares. */
export const EXPIRING_SOON_DAYS=7;

/**
 * Expiring soon, defined once: a live membership (no issue today) whose end
 * date falls from today through the next `days` days. Expired, awaiting a
 * package, frozen and quota-exhausted members are other buckets, never this
 * one — the three screens that each defined this differently now agree.
 */
export function expiringWithin(s:GymState,members:Member[],today:string,days=EXPIRING_SOON_DAYS):Member[]{
 const limit=addDays(today,days);
 return members.filter(m=>!m.archived&&!m.awaitingSubscription&&m.expires>=today&&m.expires<=limit&&membershipIssue(s,m,today)===null);
}

export function expiringSoonMembers(s:GymState,members:Member[],today:string):Member[]{
 return expiringWithin(s,members,today,EXPIRING_SOON_DAYS);
}

/**
 * Renewals needing attention (the DailyHome list): awaiting a package, already
 * expired, or expiring within the shared window. This is a work list, not the
 * Pulse proposal count — the two used to share the "needs attention" name.
 */
export function renewalAttention(members:Member[],today:string):Member[]{
 const limit=addDays(today,EXPIRING_SOON_DAYS);
 return members.filter(m=>!m.archived&&(m.awaitingSubscription||m.expires<=limit))
  .sort((a,b)=>a.expires.localeCompare(b.expires));
}

/** Pulse follow-up proposals awaiting review in one branch (the Overview stat). */
export function pulseProposals(s:GymState,branch:string){
 return s.pulse.filter(p=>p.branch===branch&&p.status==='proposed'
  &&s.members.some(m=>m.id===p.member&&m.branch===branch&&!m.archived));
}

/**
 * Outstanding money for one declared scope: non-voided invoices whose member
 * is in scope (and in `branch` when given). Reports, branch totals, the
 * collections screen and the member console all read dues from here, so a
 * labelled scope always carries the same total.
 */
export function outstandingForScope(s:GymState,scope:MemberScope&{branch?:string;member?:string}=REAL_SCOPE):number{
 const members=new Map(s.members.map(m=>[m.id,m]));
 return (s.invoices??[]).filter(i=>{
  if(i.voided)return false;
  if(scope.branch&&i.branch!==scope.branch)return false;
  if(scope.member&&i.member!==scope.member)return false;
  const m=members.get(i.member);
  // An invoice whose member record is gone still owes money; only the
  // demo/archived filters need the member, so keep it unless they apply.
  return !m||inScope(m,scope);
 }).reduce((sum,i)=>sum+outstanding(s,i),0);
}
