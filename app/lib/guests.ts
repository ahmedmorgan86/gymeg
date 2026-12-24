import {RuleError,addDays,assertMoneyOpen,type GymState} from './domain.ts';
import {isRealDay} from './real-day.ts';
import type {Invoice} from './extensions.ts';

/** A guest invitation: a named visitor the club lets in for a few days without selling
 *  a membership. It keeps who invited them and why, so a free entry is always traceable. */
export type GuestInvite={id:string;member:string;invitedBy:string;days:number;note:string;expires:string;revoked:boolean;branch:string};

/** A company the club bills as one account, with its own agreed price per member.
 *  The price lives on the company, not on the member, so renegotiating a contract
 *  never rewrites the price of anyone else's membership. */
export type Company={id:string;name:string;contact:string;phone:string;seats:number;minor:number;branch:string;archived:boolean;members:string[]};

const fail=(code='invalid'):never=>{throw new RuleError(code);};
const str=(v:unknown,max=150)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():fail();
const optStr=(v:unknown,max=150)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
const integer=(v:unknown,min=0,max=1e10)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:fail('amount');
const date=(v:unknown)=>isRealDay(v)?v:fail('dates');

/** True when the operation belonged to guest invitations or company accounts. */
export function guestsOperation(s:GymState,op:{type:string;branch:string;[k:string]:unknown},today:string,now:string,newId:()=>string,actor:string):boolean{
 s.guests??=[];s.companies??=[];
 switch(op.type){
  case 'guest.invite':{
   const member=s.members.find(m=>m.id===op.member&&m.branch===op.branch)??fail('notFound');
   if(member.archived)fail('notFound');
   const days=integer(op.days,1,30);
   const existing=s.guests.find(g=>g.member===member.id&&g.branch===op.branch&&!g.revoked);
   if(existing){existing.days=days;existing.expires=addDays(today,days);existing.note=optStr(op.note,200);}
   else{
    if(s.guests.length>=5000)fail('limit');
    s.guests.push({id:newId(),member:member.id,invitedBy:actor,days,note:optStr(op.note,200),expires:addDays(today,days),revoked:false,branch:op.branch});
   }
   member.expires=addDays(today,days);
   member.awaitingSubscription=false;
   return true;
  }
  case 'guest.revoke':{
   const invite=s.guests.find(g=>g.id===op.id&&g.branch===op.branch)??fail('notFound');
   invite.revoked=true;
   const member=s.members.find(m=>m.id===invite.member&&m.branch===op.branch);
   if(member&&member.expires>today)member.expires=today;
   return true;
  }
  case 'company.save':{
   const existing=op.id===undefined?undefined:s.companies.find(c=>c.id===op.id&&c.branch===op.branch);
   if(op.id!==undefined&&!existing)fail('notFound');
   const next={id:existing?.id??newId(),name:str(op.name),contact:optStr(op.contact,150),phone:optStr(op.phone,40),seats:integer(op.seats,0,10000),minor:integer(op.minor,0),branch:op.branch,archived:existing?.archived??false,members:existing?.members??[]};
   if(existing)Object.assign(existing,next);
   else {if(s.companies.length>=1000)fail('limit');s.companies.push(next);}
   return true;
  }
  case 'company.archive':{
   const company=s.companies.find(c=>c.id===op.id&&c.branch===op.branch)??fail('notFound');
   company.archived=!company.archived;
   return true;
  }
  case 'company.assign':{
   const company=s.companies.find(c=>c.id===op.id&&c.branch===op.branch&&!c.archived)??fail('notFound');
   const member=s.members.find(m=>m.id===op.member&&m.branch===op.branch&&!m.archived)??fail('notFound');
   const paid=integer(op.paid,0,company.minor);
   const due=op.due?date(op.due):today;
   // Repeating the same request must never bill twice: one member, one company, one due date.
   if(company.minor>0&&(s.invoices??[]).some(i=>i.branch===op.branch&&i.member===member.id&&i.company===company.id&&!i.voided&&i.due===due))fail('duplicate');
   if(company.minor>0&&paid>0&&!['cash','card','transfer'].includes(String(op.method)))fail();
   if(company.minor>0&&paid>0)assertMoneyOpen(s,op.branch,now,op.method);
   if(company.minor>0&&(s.invoices?.length??0)>=10000)fail('limit');
   if(!company.members.includes(member.id))company.members.push(member.id);
   if(company.minor>0){
    const invoice:Invoice={id:newId(),member:member.id,title:`${company.name}`,total:company.minor,due,branch:op.branch,allocations:[],voided:false,company:company.id};
    if(paid>0){
     const payment=newId();
     s.payments.push({id:payment,member:member.id,minor:paid,method:String(op.method),day:today,branch:op.branch,voided:false,createdBy:actor||null,at:now});
     invoice.allocations.push({payment,minor:paid});
    }
    s.invoices!.push(invoice);
   }
   return true;
  }
  default:return false;
 }
}
