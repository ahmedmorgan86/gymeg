export type LicenseMode='trial'|'monthly'|'annual'|'perpetual';
export type Limits={branches:number;members:number;staff:number};
export type License={tenant_id:string;plan_id:string;mode:LicenseMode;status:'pending'|'active'|'suspended';starts_at:string|null;ends_at:string|null;maintenance_until:string|null;limits:Limits;revision:number;features?:unknown};
export class CommercialError extends Error{code:string;status:number;constructor(code:string,status=400){super(code);this.code=code;this.status=status;}}
export function limits(value:unknown):Limits{const v=value as Limits;if(!v||!Number.isSafeInteger(v.branches)||v.branches<1||v.branches>10000||!Number.isSafeInteger(v.members)||v.members<1||v.members>1000000||!Number.isSafeInteger(v.staff)||v.staff<1||v.staff>100000)throw new CommercialError('limits');return{branches:v.branches,members:v.members,staff:v.staff};}
export function licenseState(license:License,now=Date.now()){
 const started=Boolean(license.starts_at)&&Date.parse(license.starts_at!)<=now;
 const expired=license.mode!=='perpetual'&&(!license.ends_at||!Number.isFinite(Date.parse(license.ends_at))||Date.parse(license.ends_at)<=now);
 const writable=license.status==='active'&&started&&!expired;
 return{writable,state:license.status!=='active'?license.status:!license.starts_at?'missingStart':!started?'scheduled':expired?'expired':'active',maintenance:license.maintenance_until!==null&&Date.parse(license.maintenance_until)>now};
}
export function plusMonths(iso:string,months:number){const d=new Date(iso);if(!Number.isFinite(d.getTime())||!Number.isSafeInteger(months)||months<1||months>120)throw new CommercialError('date');const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString();}
export function licenseGrant(current:License,mode:'monthly'|'annual'|'perpetual'|'maintenance'|'trial',now:string){
 if(mode==='maintenance'){if(current.mode!=='perpetual')throw new CommercialError('maintenanceRequiresPerpetual');const start=current.maintenance_until&&current.maintenance_until>now?current.maintenance_until:now;return{mode:current.mode,starts_at:current.starts_at??now,ends_at:null,maintenance_until:plusMonths(start,12)};}
 const continuing=current.mode===mode&&licenseState(current,Date.parse(now)).writable;
 const start=continuing&&current.ends_at&&current.ends_at>now?current.ends_at:now;
 return{mode,starts_at:continuing?current.starts_at:now,ends_at:mode==='perpetual'?null:mode==='trial'?new Date(Date.parse(now)+30*86400000).toISOString():plusMonths(start,mode==='monthly'?1:12),maintenance_until:mode==='perpetual'?plusMonths(now,12):null};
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
