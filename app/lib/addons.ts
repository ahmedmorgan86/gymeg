import {RuleError,type GymState} from './domain.ts';
import {assertCashOpen} from './finance-book.ts';
import {applyMemberCredit,settlePayment} from './member-ledger.ts';
import type {Invoice} from './extensions.ts';

/** A priced extra the club sells beside the membership: pool, sauna, nutrition plan,
 *  rehab session or anything else it prices itself. Kept in its own catalogue so the
 *  price list of a membership and the price list of an extra never mix, and sold as
 *  its own invoice line so the receipt says what was actually bought. */
export type Addon={id:string;name:string;category:AddonCategory;minor:number;branch:string;archived:boolean};
export const ADDON_CATEGORIES=['pool','sauna','nutrition','rehab','other'] as const;
export type AddonCategory=(typeof ADDON_CATEGORIES)[number];
export const addonCategoryLabels:Record<AddonCategory,{ar:string;en:string}>={
 pool:{ar:'حمام السباحة',en:'Pool'},
 sauna:{ar:'الساونا',en:'Sauna'},
 nutrition:{ar:'خطة تغذية',en:'Nutrition plan'},
 rehab:{ar:'تأهيل',en:'Rehab'},
 other:{ar:'إضافة أخرى',en:'Other extra'},
};

const fail=(code='invalid'):never=>{throw new RuleError(code);};
const str=(v:unknown,max=150)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():fail();
const integer=(v:unknown,min=0,max=1e10)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:fail('amount');
const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))?v:fail('dates');

/** True when the operation belonged to the add-on catalogue. */
export function addonsOperation(s:GymState,op:{type:string;branch:string;[k:string]:unknown},today:string,now:string,newId:()=>string,actor:string):boolean{
 s.addons??=[];
 switch(op.type){
  case 'addon.save':{
   const existing=op.id===undefined?undefined:s.addons.find(a=>a.id===op.id&&a.branch===op.branch);
   if(op.id!==undefined&&!existing)fail('notFound');
   const category=ADDON_CATEGORIES.includes(op.category as AddonCategory)?op.category as AddonCategory:'other';
   const next={id:existing?.id??newId(),name:str(op.name),category,minor:integer(op.minor,1),branch:op.branch,archived:existing?.archived??false};
   if(existing)Object.assign(existing,next);
   else {if(s.addons.length>=1000)fail('limit');s.addons.push(next);}
   return true;
  }
  case 'addon.archive':{
   const addon=s.addons.find(a=>a.id===op.id&&a.branch===op.branch)??fail('notFound');
   addon.archived=!addon.archived;
   return true;
  }
  case 'addon.sell':{
   const addon=s.addons.find(a=>a.id===op.id&&a.branch===op.branch&&!a.archived)??fail('notFound');
   const member=s.members.find(m=>m.id===op.member&&m.branch===op.branch&&!m.archived)??fail('notFound');
   const paid=integer(op.paid,0,addon.minor);
   if(paid>0&&!['cash','card','transfer'].includes(String(op.method)))fail();
   if(paid>0&&String(op.method)==='cash')assertCashOpen(s,op.branch,now);
   // A double press on the same sale is refused; a real second sale of the same extra is not.
   const stamp=Date.parse(now);
   const repeat=(s.invoices??[]).some(i=>!i.voided&&i.addon===addon.id&&i.member===member.id&&i.total===addon.minor&&i.allocations.reduce((n,a)=>n+a.minor,0)===paid&&i.at!==undefined&&Number.isFinite(stamp)&&Math.abs(stamp-Date.parse(String(i.at)))<=120000);
   if(repeat)fail('duplicate');
   if((s.invoices?.length??0)>=10000)fail('limit');
   const invoice:Invoice={id:newId(),member:member.id,title:addon.name,total:addon.minor,due:op.due?date(op.due):today,branch:op.branch,allocations:[],voided:false,addon:addon.id,at:now};
   s.invoices!.push(invoice);
   if(paid>0){
    const payment=newId();
    s.payments.push({id:payment,member:member.id,minor:paid,method:String(op.method),day:today,branch:op.branch,voided:false,createdBy:actor||null,at:now});
    // An add-on is an invoice like any other: the money it takes is settled through the same
    // allocator as every other payment, oldest due first, instead of being pinned to this invoice.
    settlePayment(s,s.payments.at(-1)!);
   }
   // Credit the member already holds settles this invoice too, in the same order.
   applyMemberCredit(s,invoice);
   return true;
  }
  default:return false;
 }
}
