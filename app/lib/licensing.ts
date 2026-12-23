export type LicenseMode='trial'|'monthly'|'annual'|'perpetual';
export type Limits={branches:number;members:number;staff:number};
export type License={tenant_id:string;plan_id:string;mode:LicenseMode;status:'pending'|'active'|'suspended';starts_at:string|null;ends_at:string|null;maintenance_until:string|null;grace_until?:string|null;cancelled_at?:string|null;cancel_reason?:string|null;limits:Limits;revision:number;features?:unknown};
// Ahmed's approved lifecycle decisions (20 Dec 2026): three grace days after the term
// ends, for trial and paid alike, and grace is never free term - a renewal inside grace
// still extends from the original ends_at. Cancellation keeps the club working until
// ends_at and then locks with no grace at all.
export const GRACE_DAYS=3;
// The free trial is 14 days, decided by Ahmed on 22 December 2026. One constant, because a number
// written in two places is a number that will disagree with itself: the copy on the site, the
// terms and this calculation all read the same value. Rows already stored keep the ends_at they
// were given - this only decides the end of a trial that starts now.
export const TRIAL_DAYS=14;
export function graceUntilFor(endsAt:string|null|undefined):string|null{const end=endsAt?Date.parse(endsAt):NaN;return Number.isFinite(end)?new Date(end+GRACE_DAYS*86400000).toISOString():null;}
export function effectiveGraceUntil(license:License):string|null{
 if(license.mode==='perpetual'||license.cancelled_at)return null;
 const stored=license.grace_until?Date.parse(license.grace_until):NaN;
 // Licences granted before grace existed have no stored value; deriving it from
 // ends_at gives those clubs the same three days instead of locking them on deploy.
 return Number.isFinite(stored)?new Date(stored).toISOString():graceUntilFor(license.ends_at);
}
export class CommercialError extends Error{code:string;status:number;constructor(code:string,status=400){super(code);this.code=code;this.status=status;}}
export function limits(value:unknown):Limits{const v=value as Limits;if(!v||!Number.isSafeInteger(v.branches)||v.branches<1||v.branches>10000||!Number.isSafeInteger(v.members)||v.members<1||v.members>1000000||!Number.isSafeInteger(v.staff)||v.staff<1||v.staff>100000)throw new CommercialError('limits');return{branches:v.branches,members:v.members,staff:v.staff};}
export function licenseState(license:License,now=Date.now()){
 const started=Boolean(license.starts_at)&&Date.parse(license.starts_at!)<=now;
 const end=license.ends_at?Date.parse(license.ends_at):NaN;
 const termEnded=license.mode!=='perpetual'&&(!Number.isFinite(end)||end<=now);
 const graceUntil=effectiveGraceUntil(license);
 const inGrace=termEnded&&Number.isFinite(end)&&graceUntil!==null&&Date.parse(graceUntil)>now;
 const expired=termEnded&&!inGrace;
 const cancelled=Boolean(license.cancelled_at)&&license.mode!=='perpetual';
 const writable=license.status==='active'&&started&&!expired;
 return{writable,state:license.status!=='active'?license.status:!license.starts_at?'missingStart':!started?'scheduled':expired?'expired':inGrace?'grace':cancelled?'cancelled':'active',grace:inGrace,graceUntil,cancelled,maintenance:license.maintenance_until!==null&&Date.parse(license.maintenance_until)>now};
}
export function plusMonths(iso:string,months:number){const d=new Date(iso);if(!Number.isFinite(d.getTime())||!Number.isSafeInteger(months)||months<1||months>120)throw new CommercialError('date');const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString();}
export function licenseGrant(current:License,mode:'monthly'|'annual'|'perpetual'|'maintenance'|'trial',now:string){
 if(mode==='maintenance'){if(current.mode!=='perpetual')throw new CommercialError('maintenanceRequiresPerpetual');const start=current.maintenance_until&&current.maintenance_until>now?current.maintenance_until:now;return{mode:current.mode,starts_at:current.starts_at??now,ends_at:null,grace_until:null,cancelled_at:null,cancel_reason:null,maintenance_until:plusMonths(start,12)};}
 const nowMs=Date.parse(now);
 const state=licenseState(current,nowMs);
 const endMs=current.ends_at?Date.parse(current.ends_at):NaN;
 // Time already paid for is never thrown away and dead time is never charged.
 //  - same term, still in term or in grace: the new term stacks on the old end, so the grace
 //    window is not paid for twice;
 //  - a term change (monthly <-> annual) or a trial converting while it still has days left:
 //    the paid days are carried as a duration onto the end of the new term, not by stacking the
 //    calendar. Example: 29 paid days left on 31 January, changed to monthly, ends 29 March - the
 //    club gets its 29 days plus a full month. Stacking would have ended 1 April, which is the
 //    same 29 days counted through February's 28. Neither shortchanges the club; the rule is
 //    duration, and the subscription screen states the same days and hours.
 //    the new term starts today and every remaining paid day is carried onto its end, so
 //    switching from annual to monthly on day 14 keeps the 351 days the club paid for;
 //  - locked past the end (with or without grace): the new term starts on approval day, so a
 //    club locked for five days is not charged for those five days.
 // A suspended licence is still paid: suspension stops writes, it does not spend the term.
 const suspended=current.status==='suspended';
 const locked=Number.isFinite(endMs)&&nowMs>endMs&&!state.grace;
 // Carrying paid time forward is about a paid term or a trial the club is leaving; a trial is
 // free time, so a licence switched to trial starts its 14 days today.
 const paidTimeLeft=mode!=='trial'?paidTimeLeftMs(current,now):0;
 // A renewal in grace stacks from the original ends_at whatever the term is: the grace window is
 // free days, so starting the new term on the approval day would sell them as paid term.
 const stacksOnOldEnd=Number.isFinite(endMs)&&current.mode!=='perpetual'&&mode!=='trial'
  &&!locked
  &&(state.grace||(current.mode===mode&&(state.writable||suspended)));
 const continuing=current.mode===mode&&state.writable;
 const start=stacksOnOldEnd?current.ends_at!:now;
 const base=mode==='perpetual'?null:mode==='trial'?new Date(nowMs+TRIAL_DAYS*86400000).toISOString():plusMonths(start,mode==='monthly'?1:12);
 const ends_at=base!==null&&paidTimeLeft>0&&!stacksOnOldEnd?new Date(Date.parse(base)+paidTimeLeft).toISOString():base;
 return{mode,starts_at:continuing?current.starts_at:now,ends_at,grace_until:graceUntilFor(ends_at),cancelled_at:null,cancel_reason:null,maintenance_until:mode==='perpetual'?plusMonths(now,12):null};
}
// The paid time a licence still has in it, in milliseconds: the exact amount licenseGrant carries
// onto a new term, so a screen that promises it and the grant itself cannot disagree.
export type PaidTerm={status:string;ends_at:string|null};
export function paidTimeLeftMs(current:PaidTerm,now:string):number{
 const nowMs=Date.parse(now);if(!Number.isFinite(nowMs))return 0;
 const endMs=current.ends_at?Date.parse(current.ends_at):NaN;
 // A suspended licence is not writable, but its paid days are still owed to the club. The parameter
 // is the two fields this needs, so the club screen can ask without building a whole licence row.
 const stillPaid=current.status==='active'||current.status==='suspended';
 return Number.isFinite(endMs)&&stillPaid&&endMs>nowMs?endMs-nowMs:0;
}

export function assertGrowth(cap:Limits,before:{branches:number;members:number},after:{branches:number;members:number}){for(const field of ['branches','members'] as const)if(after[field]>cap[field]&&after[field]>before[field])throw new CommercialError(field==='branches'?'branchLimit':'memberLimit',403);}

// Inviting or restoring one more staff member past the plan's staff limit is refused here,
// so the cap is enforced by the server and not only explained in the plan editor.
export function assertStaffRoom(cap:Limits,activeStaff:number){if(activeStaff>=cap.staff)throw new CommercialError('staffLimit',403);}
export function priceMinor(value:unknown,optional=false){if(optional&&(value===null||value===''))return null;const amount=typeof value==='string'?Number(value):value;if(!Number.isSafeInteger(amount)||Number(amount)<0||Number(amount)>100000000000)throw new CommercialError('amount');return Number(amount);}

export function trialClosed(license:License|null|undefined,now=Date.now()){return license?.mode==='trial'&&!licenseState(license,now).writable;}

export function trialWorkspaceLocked(license:License|null|undefined,online:boolean,support=false,platformOwnerAccess=false){return !support&&!platformOwnerAccess&&license?.mode==='trial'&&(!online||!licenseState(license).writable);}

// A club is locked out of the app - not read-only - when its subscription has run out or
// when the platform owner has suspended it. The two are separate states on purpose: an
// expired club is asked to renew, a suspended one is asked to contact the owner, and one
// message for both would tell a suspended club something untrue.
//
// What never locks: a perpetual licence, and a licence that has not started yet (a club
// created on a paid plan stays read-only until it is activated, which is how sign-up
// works today). The platform owner's own access and the platform panel are outside this
// predicate: context() checks platformOwnerAccess and support before it, and the panel
// never calls context() at all.
export type ClosedCode='trialExpired'|'subscriptionEnded'|'subscriptionSuspended';
export function closedCode(license:License|null|undefined,now=Date.now()):ClosedCode|null{
 if(!license)return null;
 if(license.status==='suspended')return 'subscriptionSuspended';
 if(license.mode==='perpetual'||license.status!=='active')return null;
 if(licenseState(license,now).state!=='expired')return null;
 return license.mode==='trial'?'trialExpired':'subscriptionEnded';
}
export function subscriptionClosed(license:License|null|undefined,now=Date.now()){return closedCode(license,now)!==null;}

/**
 * Whether an account may hold a session at all (23 December 2026).
 *
 * Ahmed's words: a club whose subscription has ended «ميسمحش بالدخول ليه نهائيا» - not let in at all.
 * What shipped before was a workspace lock: the club could still sign in and look around the account
 * area, which is not what he asked for. This decides the sign-in itself, and it decides it from the
 * licence rows on every attempt, so nothing is cached and no row is touched: the moment the platform
 * owner activates the club, the same credentials work again.
 *
 * Never refused: a platform administrator, an account with no club yet (sign-up has to be able to
 * sign in), a club on the owner's free plan, and an account that still has one open club - that
 * person signs in to the club that is running, and the closed one answers with its own lock screen.
 */
export function loginRefusalFrom(clubs: readonly {plan_id?: string | null; license: License | null | undefined}[], now = Date.now()): ClosedCode | null {
  if (!clubs.length) return null;
  let refused: ClosedCode | null = null;
  for (const club of clubs) {
    if (club.plan_id === 'platform-owner-free') return null;
    const code = closedCode(club.license ?? null, now);
    if (!code) return null;
    refused = refused ?? code;
  }
  return refused;
}

// Whole days left, rounded up, so the last day reads "1 day left" and the day it ends
// reads 0. Null when the licence has no end (perpetual, or no date yet).
export function daysLeft(license:{mode?:string;ends_at?:string|null}|null|undefined,now=Date.now()):number|null{
 if(!license||license.mode==='perpetual'||!license.ends_at)return null;
 const end=Date.parse(license.ends_at);
 if(!Number.isFinite(end))return null;
 return Math.max(0,Math.ceil((end-now)/86400000));
}

// The warning window the owner asked for: the app itself says something at seven days,
// three days and one day, and the notice turns into a warning inside seven.
export const SUBSCRIPTION_WARNING_DAYS=7;

// The three steps above, as one answer both screens read from: a week out it is information,
// three days out it is a warning, and the last day is red. It lives next to the window it
// comes from so the workspace banner and the /clubs subscription screen cannot drift apart
// on where the steps fall.
export type ExpiryLevel='calm'|'warning'|'urgent'|'danger';
export function expiryLevel(left:number|null):ExpiryLevel{
 if(left===null)return 'calm';
 if(left<=1)return 'danger';
 if(left<=3)return 'urgent';
 if(left<=SUBSCRIPTION_WARNING_DAYS)return 'warning';
 return 'calm';
}

// Whole grace days left, rounded up like daysLeft; null outside grace.
export function graceDaysLeft(license:License|null|undefined,now=Date.now()):number|null{
 if(!license)return null;
 const state=licenseState(license,now);
 if(!state.grace||!state.graceUntil)return null;
 return Math.max(0,Math.ceil((Date.parse(state.graceUntil)-now)/86400000));
}
