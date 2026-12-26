import {RuleError,dayAt,days,type GymState,type Member,type Operation} from './domain.ts';
import {branchMembers} from './member-scope.ts';
import {bookedExpiry,membershipPeriod} from './membership-periods.ts';
import {membershipIssue,outstanding} from './extensions.ts';
import {visitStillPresent} from './presence-rule.ts';
import {displayMemberPhone,keepsTypedPhone,normalizeMemberPhone} from './member-phone-format.ts';

export type MembershipCard={code:string;status:'active'|'lost'|'replaced'|'cancelled';issuedAt:string|null;cancelledAt?:string;restoredAt?:string;reason:string;actor:string;history:{at:string;action:string;actor:string;reason:string}[]};
export type ReceptionPolicy={autoExitMinutes:number;warningDays:number;blockDebt:boolean};
export const defaultReceptionPolicy:ReceptionPolicy={autoExitMinutes:120,warningDays:5,blockDebt:false};
export function receptionPolicy(s:GymState):ReceptionPolicy{return {...defaultReceptionPolicy,...s.settings.reception};}
export function normalizeDigits(v:string){return v.replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.includes(c)?'٠١٢٣٤٥٦٧٨٩'.indexOf(c):'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));}
export function normalizeArabic(v:string){return normalizeDigits(typeof v==='string'?v:'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\u064B-\u065F]/g,'');}
export function fullName(v:unknown){const name=typeof v==='string'?v.replace(/\s+/gu,' ').trim():'';if(name.length>150||name.split(' ').filter(Boolean).length<2)throw new RuleError('fullName');return name;}
// Any shape a person types is accepted and stored as E.164. A landline or a foreign number
// written by hand is a real number the club must be able to keep, so it is stored as typed and
// shows up as unreachable for WhatsApp instead of blocking the member form; only text with no
// phone in it at all is refused.
export function memberPhone(v:unknown,optional=false){const raw=typeof v==='string'?v.trim():'';if(optional&&!raw)return '';const phone=normalizeMemberPhone(raw);if(phone)return phone;if(keepsTypedPhone(raw))return raw;throw new RuleError('phone11');}
export function discountTotal(base:number,kind:unknown,value:unknown){if(!Number.isSafeInteger(base)||base<0||base>1e10||!['none','fixed','percent'].includes(String(kind))||typeof value!=='number'||!Number.isFinite(value)||value<0)throw new RuleError('discount');let discount=0;if(kind==='fixed'){if(!Number.isSafeInteger(value))throw new RuleError('discount');discount=value;}if(kind==='percent'){if(value>100||Math.abs(Math.round(value*100)-value*100)>1e-8)throw new RuleError('discount');discount=Math.round(base*value/100);}if(discount>base)throw new RuleError('discount');return {base,kind:kind as 'none'|'fixed'|'percent',value,discount,total:base-discount};}
export function validCard(code:unknown){const c=normalizeDigits(typeof code==='string'?code:'').trim().toUpperCase();if(!/^[A-Z0-9][A-Z0-9._-]{0,63}$/.test(c))throw new RuleError('invalid');return c;}
export function cardHistory(m:Member):MembershipCard[]{return m.cards??(m.card?[{code:m.card,status:'active',issuedAt:null,reason:'كارت سابق قبل ترقية النظام',actor:'legacy',history:[]}]:[]);}
export function changeCard(s:GymState,m:Member,code:string|null,action:'issue'|'replace'|'restore'|'revoke',now:string,actor:string,reason:string){
 if(m.archived)throw new RuleError('inactive');m.cards=structuredClone(cardHistory(m));if(m.cards.length>=1000||m.cards.some(c=>c.history.length>=1000))throw new RuleError('limit');const target=code?validCard(code):null;
 if(target&&s.members.some(x=>x.id!==m.id&&cardHistory(x).some(c=>c.code===target)))throw new RuleError('cardUsed');
 const old=m.cards.find(c=>c.code===target);if(action==='restore'&&!old)throw new RuleError('notFound');if(action!=='restore'&&old&&old.status!=='active')throw new RuleError('cardUsed');if(target===m.card&&action!=='revoke')return;
 for(const c of m.cards.filter(c=>c.status==='active')){c.status=action==='replace'?'lost':action==='revoke'?'cancelled':'replaced';c.cancelledAt=now;c.history.push({at:now,action:c.status,actor,reason});}
 if(target){if(old){old.status='active';old.restoredAt=now;old.history.push({at:now,action:'restored',actor,reason});}else m.cards.push({code:target,status:'active',issuedAt:now,reason,actor,history:[{at:now,action:'issued',actor,reason}]});m.card=target;}else delete m.card;
}
export function closeExpiredVisits(source:GymState,now:string){const s=structuredClone(source),limit=receptionPolicy(s).autoExitMinutes*60000;let count=0;for(const v of s.visits){if(v.leftAt)continue;const at=Date.parse(v.activeAt??v.at);if(at+limit<=Date.parse(now)){v.leftAt=new Date(at+limit).toISOString();v.exitType='automatic';count++;}}return {state:s,count};}
export function debt(s:GymState,id:string){return (s.invoices??[]).filter(i=>i.member===id&&!i.voided).reduce((n,i)=>n+outstanding(s,i),0);}
export function memberSummary(s:GymState,m:Member,now:string){const today=dayAt(now,s.settings.timezone),period=membershipPeriod(m,today),policy=receptionPolicy(s),visits=s.visits.filter(v=>v.member===m.id),current=(()=>{const stamp=Date.parse(now);let best:GymState['visits'][number]|undefined;for(const v of visits){const clock=Date.parse(v.activeAt??v.at);if(!(clock<=stamp))continue;if(!best||clock>Date.parse(best.activeAt??best.at))best=v;}return best&&visitStillPresent(best,stamp,policy.autoExitMinutes)?best:undefined;})(),issue=membershipIssue(s,m,today),remaining=days(today,bookedExpiry(m)),renewsUntil=bookedExpiry(m),daysToCurrentEnd=days(today,period?.end??bookedExpiry(m)),invoices=(s.invoices??[]).filter(i=>i.member===m.id&&!i.voided),used=period?visits.filter(v=>v.periodId===period.id||!v.periodId&&v.day>=period.start&&v.day<=period.end).reduce((n,v)=>n+(period.quotaMode==='sessions'?(v.sessions?.length??0)+1:1),0):visits.length;return {period,current,issue,remaining,daysToCurrentEnd,renewsUntil,debt:debt(s,m.id),status:issue?'expired':remaining<=policy.warningDays?'warning':'active',plan:s.plans?.find(p=>p.id===period?.plan),used,visitsRemaining:period?.visits==null?null:Math.max(0,period.visits-used),invoices,paid:s.payments.filter(p=>p.member===m.id&&!p.voided).reduce((n,p)=>n+p.minor,0),last:visits.slice().sort((a,b)=>b.at.localeCompare(a.at))[0]};}
export function durationClock(ms:number){const n=Math.max(0,Math.floor(ms/1000));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');}
export {displayDate} from './display-date.ts';
export function durationTone(minutes:number){return minutes>=120?'red':minutes>=90?'orange':minutes>=60?'yellow':'green';}
export function consoleSearch(s:GymState,m:Member,now:string,x=memberSummary(s,m,now)){const raw=[m.id,m.membershipNumber,m.name,m.phone,displayMemberPhone(m.phone),m.extraPhone,displayMemberPhone(m.extraPhone),m.email,m.card,m.address,m.notes,m.joined,m.expires,m.birthDate,m.gender,x.plan?.name,x.status,x.debt/100,x.current?.at,x.current?'حاضر موجود':'غائب',x.status==='active'?'ساري':x.status==='warning'?'قريب':'منتهي'].join(' ');return (normalizeDigits(raw)+' '+normalizeArabic(raw)).toLocaleLowerCase();}
export const memberEmailPattern=/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
export function saveMemberDetails(m:Member,op:Operation,today:string){m.name=fullName(op.name);m.phone=memberPhone(op.phone);m.extraPhone=memberPhone(op.extraPhone,true);
 if(op.email!==undefined){const email=typeof op.email==='string'?op.email.trim().toLowerCase():'';if(email.length>200||(email&&!memberEmailPattern.test(email)))throw new RuleError('email');if(email)m.email=email;else delete m.email;}for(const key of ['address','notes','subscriptionNotes'] as const){if(typeof op[key]!=='string'||String(op[key]).length>1000)throw new RuleError('invalid');m[key]=String(op[key]).trim();}if(!['male','female','unspecified'].includes(String(op.gender)))throw new RuleError('invalid');m.gender=op.gender as Member['gender'];if(op.birthDate){if(typeof op.birthDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(op.birthDate)||!Number.isFinite(Date.parse(op.birthDate))||new Date(op.birthDate+'T12:00:00Z').toISOString().slice(0,10)!==op.birthDate||op.birthDate>today)throw new RuleError('dates');m.birthDate=op.birthDate;}else delete m.birthDate;}

/** Partition once rather than scanning all club transactions for every member on each clock tick. */
export function consoleIndex(s:GymState,branch:string,now:string){
 const group=<T extends {member:string}>(rows:T[])=>{const map=new Map<string,T[]>();for(const row of rows){const list=map.get(row.member)??[];list.push(row);map.set(row.member,list);}return map;};
 const visits=group(s.visits.filter(v=>v.branch===branch)),payments=group(s.payments.filter(v=>v.branch===branch)),invoices=group((s.invoices??[]).filter(v=>v.branch===branch));
 return branchMembers(s,branch,{demo:true}).map(m=>{const local={...s,members:[m],visits:visits.get(m.id)??[],payments:payments.get(m.id)??[],invoices:invoices.get(m.id)??[]};const summary=memberSummary(local,m,now);return {m,summary,search:consoleSearch(local,m,now,summary)};});
}
