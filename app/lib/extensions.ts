import {discountTotal,changeCard} from './member-console.ts';
import {isRealDay} from './real-day.ts';
import {assertCashOpen} from './finance-book.ts';
import {membershipPeriods,membershipPeriod,syncMembership,shiftMembership} from './membership-periods.ts';
import {invoiceOutstanding,allocatePayment,paymentAvailable,applyMemberCredit,memberCredit,settlePayment,voidInvoiceWithRelease} from './member-ledger.ts';
import {trainingOperation} from "./training.ts";
import {renumberMemberships} from './membership-number.ts';
import {RuleError,addDays,days,type GymState,type Member,type Operation} from './domain.ts';
export type Plan={quotaMode?:'days'|'sessions';id:string;name:string;days:number;visits:number|null;minor:number;branch:string;archived:boolean};
export type Promotion={id:string;branch:string;code:string;name:string;kind:'percent'|'fixed';value:number;from:string;to:string;maxUses:number|null;uses:number;appliesTo:'sale'|'renewal'|'both';archived:boolean};
export type Invoice={pricing?:ReturnType<typeof discountTotal>&{promo?:{id:string;code:string;name:string}};category?:'coaching';addon?:string;company?:string;at?:string;id:string;member:string;title:string;total:number;due:string;branch:string;allocations:{payment:string;minor:number}[];voided:boolean};
export type FollowUp={id:string;pulse:string;member:string;day:string;outcome:'contacted'|'no-answer'|'renewed'|'returned';note:string;branch:string};
export type Freeze={from:string;to:string;cancelled?:boolean};
export function normalize(s:GymState):GymState {s.cashClosures??=[];s.suppliers??=[];s.announcements??=[];s.products??=[];s.stockLots??=[];s.shopSales??=[];s.plans??=[];s.promotions??=[];s.invoices??=[];s.followUps??=[];s.programs??=[];s.trainingAssignments??=[];s.trainingSessions??=[];return s;}
const fail=(code='invalid'):never=>{throw new RuleError(code);};
const str=(v:unknown,max=150)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():fail();
const integer=(v:unknown,min=0,max=1e10)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:fail('amount');
const date=(v:unknown)=>isRealDay(v)?v:fail('dates');
export function membershipIssue(s:GymState,m:Member,on:string):string|null{
 if(m.awaitingSubscription)return "inactive";const period=membershipPeriod(m,on);if(membershipPeriods(m).length&&!period)return "inactive";
 if(m.archived||m.joined>on||m.expires<on)return 'inactive';
 if(m.freezes?.some(f=>!f.cancelled&&f.from<=on&&f.to>=on))return 'frozen';
 if(period?.visits!=null&&s.visits.filter(v=>v.member===m.id&&v.branch===m.branch&&(v.periodId?v.periodId===period.id:v.day>=period.start&&v.day<=period.end)&&v.day<=on).reduce((n,v)=>n+(period.quotaMode==='sessions'?(v.sessions?.length??0)+1:1),0)>=period.visits)return 'quota';
 return null;
}
export const outstanding=invoiceOutstanding;
function releasePromo(s:GymState,i:Invoice){const id=i.pricing?.promo?.id;const p=id?s.promotions?.find(x=>x.id===id&&x.branch===i.branch):undefined;if(p&&p.uses>0)p.uses-=1;}
export function extension(s:GymState,op:Operation,today:string,now:string,newId:()=>string,actor:string,detail?:(value:string)=>void):boolean{
 normalize(s);if(op.type==='membership.renumber'){renumberMemberships(s);return true;}
if(op.type==='coach.account'){const user=typeof op.user==='string'?op.user:'';if(!user)throw new RuleError('invalid');s.settings.coachLinks??={};const coach=typeof op.coach==='string'?op.coach:'';if(!coach)delete s.settings.coachLinks[user];else{if(!s.coaches?.some(c=>c.id===coach&&!c.archived))throw new RuleError('notFound');s.settings.coachLinks[user]=coach;}return true;}if(trainingOperation(s,op,today,newId))return true;const member=()=>s.members.find(m=>m.id===op.id&&m.branch===op.branch)??fail('notFound');
 switch(op.type){
 case 'plan.save':{const existing=op.id===undefined?undefined:s.plans!.find(p=>p.id===op.id&&p.branch===op.branch);if(op.id!==undefined&&!existing)fail('notFound');const p:Plan={quotaMode:existing?.quotaMode,id:existing?.id??newId(),name:str(op.name),days:integer(op.days,1,3660),visits:op.visits===null?null:integer(op.visits,1,10000),minor:integer(op.minor,1),branch:op.branch,archived:existing?.archived??false};if(existing)Object.assign(existing,p);else s.plans!.push(p);return true;}
 case 'promotion.save':{const existing=op.id===undefined?undefined:s.promotions!.find(x=>x.id===op.id&&x.branch===op.branch);if(op.id!==undefined&&!existing)fail('notFound');const kind=op.kind==='fixed'?'fixed':op.kind==='percent'?'percent':fail();const value=kind==='percent'?(typeof op.value==='number'&&op.value>0&&op.value<=100&&Math.abs(Math.round(op.value*100)-op.value*100)<1e-8?op.value:fail('discount')):integer(op.value,1);const from=date(op.from),to=date(op.to);if(to<from)fail('dates');const maxUses=op.maxUses===null||op.maxUses===undefined?null:integer(op.maxUses,1,1e6);if(existing&&maxUses!==null&&maxUses<existing.uses)fail('limit');const code=str(op.code,40).toUpperCase().replace(/\s+/g,'');if(s.promotions!.some(x=>x.branch===op.branch&&x.code===code&&x.id!==existing?.id))fail('duplicate');if(!existing&&s.promotions!.length>=1000)fail('limit');const appliesTo=['sale','renewal','both'].includes(String(op.appliesTo))?op.appliesTo as Promotion['appliesTo']:'both';const p:Promotion={id:existing?.id??newId(),branch:op.branch,code,name:str(op.name),kind,value,from,to,maxUses,uses:existing?.uses??0,appliesTo,archived:existing?.archived??false};if(existing)Object.assign(existing,p);else s.promotions!.push(p);return true;}
 case 'promotion.archive':{const p=s.promotions!.find(x=>x.id===op.id&&x.branch===op.branch)??fail('notFound');p.archived=!p.archived;return true;}
 case 'plan.archive':{const p=s.plans!.find(p=>p.id===op.id&&p.branch===op.branch)??fail('notFound');p.archived=!p.archived;return true;}
 case 'plan.assign':{const m=member();if(m.archived)fail('inactive');const p=s.plans!.find(p=>p.id===op.plan&&p.branch===op.branch&&!p.archived)??fail('notFound');let start=date(op.start);if(start<addDays(today,-366)||start>addDays(today,365))fail('dates');if(m.freezes?.some(f=>!f.cancelled&&f.to>=today))fail('frozen');let pricing:Invoice['pricing']=discountTotal(p.minor,op.discountKind??'none',op.discountValue??0);if(op.promo!==undefined&&op.promo!==null&&op.promo!==''){if((op.discountKind??'none')!=='none')fail('discount');const promo=s.promotions!.find(x=>x.id===op.promo&&x.branch===op.branch)??fail('notFound');const renewal=membershipPeriods(m).some(x=>!x.cancelled&&x.plan!==null);if(promo.archived||today<promo.from||today>promo.to||(promo.maxUses!==null&&promo.uses>=promo.maxUses)||(promo.appliesTo==='sale'&&renewal)||(promo.appliesTo==='renewal'&&!renewal))fail('promotion');pricing={...discountTotal(p.minor,promo.kind,promo.kind==='fixed'?Math.min(promo.value,p.minor):promo.value),promo:{id:promo.id,code:promo.code,name:promo.name}};promo.uses+=1;}const payable=Math.max(0,pricing.total-memberCredit(s,m.id,op.branch));
/* A payment larger than what the package costs is refused by name, not as a generic bad amount:
   the form that sent it has to tell the person which number to change (2026-12-22). */
const paid=integer(op.paid,0,1e10);
if(paid>payable)fail('paidExceeds');if(!['cash','card','transfer'].includes(String(op.method)))fail();if(paid>0&&String(op.method)==='cash')assertCashOpen(s,op.branch,now);const periods=membershipPeriods(m).map(period=>({...period}));if(!periods.length&&!m.awaitingSubscription)periods.push({id:'legacy:'+m.id,plan:null,start:m.joined,end:m.expires,visits:null});if(op.startMode!==undefined&&!['scheduled','replaceCurrent'].includes(String(op.startMode)))fail();if(op.startMode==='replaceCurrent'){if(op.confirmReplace!==true)fail('approval');const active=membershipPeriod({...m,membershipPeriods:periods},today);start=today;if(active){active.originalEnd=active.end;if(active.start===today)active.cancelled=true;else active.end=addDays(today,-1);}if(periods.some(period=>!period.cancelled&&period.end>=start&&period.start<=addDays(start,p.days-1)))fail('pendingRenewals');}else{start=planAssignStart(periods,start);}if(start>addDays(today,3660))fail('dates');if(periods.length>=1000)fail('limit');const invoiceId=newId();periods.push({id:newId(),createdAt:now,quotaMode:op.quotaMode==='sessions'?'sessions':op.quotaMode==='days'?'days':p.quotaMode??'days',plan:p.id,start,end:addDays(start,p.days-1),visits:p.visits,invoice:invoiceId});m.membershipPeriods=periods;m.awaitingSubscription=false;syncMembership(m,today);const invoice:Invoice={id:invoiceId,member:m.id,title:p.name,total:pricing.total,pricing,due:op.due?date(op.due):today,branch:op.branch,allocations:[],voided:false};if(paid){const id=newId();s.payments.push({id,member:m.id,minor:paid,method:String(op.method),day:today,branch:op.branch,voided:false,createdBy:actor||null,at:now});s.payments.at(-1)!.id=id;}
  s.invoices!.push(invoice);
  // The money this sale took is settled by the one allocator, oldest due first, exactly like
  // every other payment; the member's existing credit then settles what is left, same order.
  if(paid>0){const payment=s.payments.at(-1)!;settlePayment(s,payment);}
  applyMemberCredit(s,invoice);return true;}
 case 'period.cancel':{const m=member();const reason=str(op.reason,500);const list=membershipPeriods(m).map(x=>({...x}));const t=list.find(x=>x.id===op.period)??fail('notFound');if(t.cancelled||t.plan===null||t.start<=today)fail('transition');if(list.some(x=>!x.cancelled&&x.id!==t.id&&x.start>t.start))fail('pendingRenewals');if(s.visits.some(v=>v.member===m.id&&(v.periodId===t.id||(!v.periodId&&v.day>=t.start&&v.day<=t.end))))fail('transition');if(list.filter(x=>!x.cancelled).length<2)fail('transition');if(t.invoice===undefined)fail('billingLink');const inv=s.invoices!.find(i=>i.id===t.invoice&&i.member===m.id&&i.branch===op.branch)??fail('billingLink');if(!inv.voided){if(inv.allocations.some(a=>s.payments.some(p=>p.id===a.payment&&!p.voided)))fail('hasPayments');inv.voided=true;releasePromo(s,inv);}t.cancelled=true;m.membershipPeriods=list;syncMembership(m,today);void reason;return true;}
 case 'member.freeze':{const m=member();const to=date(op.to);if(membershipIssue(s,m,today)||to<today||to>addDays(today,365))fail('inactive');m.freezes??=[];m.freezes.push({from:today,to});shiftMembership(m,today,days(today,to)+1,addDays);return true;}
 case 'member.unfreeze':{const m=member();const f=m.freezes?.find(f=>!f.cancelled&&f.from<=today&&f.to>=today)??fail('notFound');shiftMembership(m,today,-(days(today,f.to)+1),addDays);if(f.from===today)f.cancelled=true;else f.to=addDays(today,-1);return true;}
 case 'invoice.pay':{const i=s.invoices!.find(i=>i.id===op.id&&i.branch===op.branch&&!i.voided)??fail('notFound');const minor=integer(op.minor,1,outstanding(s,i));if(!['cash','card','transfer'].includes(String(op.method)))fail();if(String(op.method)==='cash')assertCashOpen(s,op.branch,now);const id=newId();s.payments.push({id,member:i.member,minor,day:today,method:String(op.method),branch:op.branch,voided:false,createdBy:actor||null,at:now,...(i.category?{category:i.category}:{})});i.allocations.push({payment:id,minor});return true;}
 case 'invoice.allocate':{const invoice=s.invoices!.find(i=>i.id===op.id&&i.branch===op.branch&&!i.voided)??fail('notFound');const payment=s.payments.find(p=>p.id===op.payment&&p.member===invoice.member&&p.branch===op.branch&&!p.voided)??fail('notFound');const minor=integer(op.minor,1,Math.min(paymentAvailable(s,payment),outstanding(s,invoice)));allocatePayment(s,payment,invoice,minor);return true;}
 case 'invoice.void':{const i=s.invoices!.find(i=>i.id===op.id&&i.branch===op.branch&&!i.voided)??fail('notFound');str(op.reason,500);
 /* The receipt and the amount released from it are the only proof of who paid a voided invoice, and
    voidInvoiceWithRelease clears the allocations, so the pairs are read first and handed to the
    event. Amounts are minor units, the same integers the ledger stores, so nothing is rounded on
    the way into the log (23 December 2026). */
 const released=(i.allocations??[]).filter(a=>s.payments.some(p=>p.id===a.payment&&!p.voided&&p.member===i.member&&p.branch===i.branch)).map(a=>`${a.payment}:${a.minor}`);
 if(released.length)detail?.(released.join(' · '));
 voidInvoiceWithRelease(s,i);releasePromo(s,i);return true;}
 case 'cards.issue':{if(!Array.isArray(op.ids)||op.ids.length<1||op.ids.length>100)fail();const ids=new Set(op.ids as string[]);const ms=s.members.filter(m=>ids.has(m.id)&&m.branch===op.branch&&!m.archived);if(ms.length!==ids.size)fail('notFound');for(const m of ms)if(!m.card)changeCard(s,m,'GOS'+newId().replaceAll('-','').slice(0,24).toUpperCase(),'issue',now,'batch','إصدار جماعي');return true;}
 case 'pulse.followup':{const p=s.pulse.find(p=>p.id===op.id&&p.branch===op.branch&&p.status==='approved')??fail('approval');if(!['contacted','no-answer','renewed','returned'].includes(String(op.outcome)))fail();s.followUps!.push({id:newId(),pulse:p.id,member:p.member,day:today,outcome:op.outcome as FollowUp['outcome'],note:str(op.note,500),branch:op.branch});return true;}
 default:return false;
 }
}

/** The start a scheduled plan assignment actually takes: the requested date, or the day after the last
 *  reserved period when that is later. The renewal preview and the saved period both call this, so the
 *  screen cannot show one date and store another. `replaceCurrent` is handled by the caller, which passes
 *  today and ends the running period. */
export function planAssignStart(periods:{end:string;cancelled?:boolean}[],requested:string):string{
 const tail=periods.filter(period=>!period.cancelled).reduce((end,period)=>period.end>end?period.end:end,'');
 return tail>=requested?addDays(tail,1):requested;
}
