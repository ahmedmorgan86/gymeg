import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';import {validateBackup} from '../app/lib/backup.ts';
const now='2026-12-06T10:00:00Z',op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'Owner',randomUUID);

function withMember(){
 let s=op(emptyState(),'member.save',{name:'Guest Person',joined:'2026-12-06',expires:'2026-12-06'});
 return {s,member:s.members[0].id};
}

test('a guest invitation gives the visitor a real membership with an end date and a named inviter',()=>{
 const {s,member}=withMember();
 const next=op(s,'guest.invite',{member,days:3,note:'صديق عضو — دعوة من الاستقبال'});
 const guest=next.members.find(m=>m.id===member);
 assert.equal(guest.expires,'2026-12-09');
 assert.equal(guest.awaitingSubscription,false);
 assert.equal(next.guests.length,1);
 assert.equal(next.guests[0].invitedBy,'Owner');
 assert.equal(next.guests[0].expires,'2026-12-09');
 assert.equal(next.guests[0].days,3);
 assert.equal(next.guests[0].note,'صديق عضو — دعوة من الاستقبال');
 assert.doesNotThrow(()=>validateBackup(next));
});

test('a guest invitation is capped at 30 days, refuses an unknown member and never duplicates',()=>{
 const {s,member}=withMember();
 assert.throws(()=>op(s,'guest.invite',{member,days:0}));
 assert.throws(()=>op(s,'guest.invite',{member,days:31}));
 assert.throws(()=>op(s,'guest.invite',{member:'missing',days:2}));
 let next=op(s,'guest.invite',{member,days:2});
 next=op(next,'guest.invite',{member,days:7,note:'مدّها'});
 assert.equal(next.guests.length,1);
 assert.equal(next.guests[0].days,7);
 assert.equal(next.members.find(m=>m.id===member).expires,'2026-12-13');
});

test('revoking a guest invitation ends the access the same day',()=>{
 const {s,member}=withMember();
 let next=op(s,'guest.invite',{member,days:5});
 const id=next.guests[0].id;
 next=op(next,'guest.revoke',{id});
 assert.equal(next.guests[0].revoked,true);
 assert.equal(next.members.find(m=>m.id===member).expires,'2026-12-06');
 assert.throws(()=>op(next,'guest.revoke',{id:'missing'}));
});

test('a company keeps its own agreed price and bills the linked member at that price',()=>{
 let {s,member}=withMember();
 s=op(s,'company.save',{name:'Nile Logistics',contact:'هبة',phone:'+201000000000',seats:25,minor:60000});
 const company=s.companies[0];
 assert.equal(company.minor,60000);
 s=op(s,'company.assign',{id:company.id,member,paid:20000,method:'transfer'});
 assert.deepEqual(s.companies[0].members,[member]);
 const invoice=s.invoices.at(-1);
 assert.equal(invoice.title,'Nile Logistics');
 assert.equal(invoice.total,60000);
 assert.equal(invoice.company,company.id);
 assert.equal(invoice.allocations[0].minor,20000);
 assert.doesNotThrow(()=>validateBackup(s));
});

test('an archived company cannot take new members and an overpayment is refused',()=>{
 let {s,member}=withMember();
 s=op(s,'company.save',{name:'Cairo Bank',seats:10,minor:50000});
 const id=s.companies[0].id;
 assert.throws(()=>op(s,'company.assign',{id,member,paid:50001,method:'cash'}));
 s=op(s,'company.archive',{id});
 assert.throws(()=>op(s,'company.assign',{id,member,paid:0}));
 assert.equal(s.invoices.length,0);
});

test('a company with no agreed price links the member without inventing an invoice',()=>{
 let {s,member}=withMember();
 s=op(s,'company.save',{name:'Startup',seats:3,minor:0});
 s=op(s,'company.assign',{id:s.companies[0].id,member,paid:0});
 assert.equal(s.invoices.length,0);
 assert.deepEqual(s.companies[0].members,[member]);
});

test('pressing link-and-invoice twice for the same member and company bills once',()=>{
 let {s,member}=withMember();
 s=op(s,'company.save',{name:'Nile Logistics',seats:10,minor:60000});
 const id=s.companies[0].id;
 const request={id,member,paid:20000,method:'cash'};
 s=op(s,'company.assign',request);
 assert.equal(s.invoices.length,1);
 assert.equal(s.payments.length,1);
 assert.equal(s.companies[0].members.length,1);
 assert.throws(()=>op(s,'company.assign',request),/duplicate/);
 assert.equal(s.invoices.length,1);
 assert.equal(s.payments.length,1);
 assert.equal(s.companies[0].members.length,1);
 assert.throws(()=>op(s,'company.assign',{...request,paid:0}),/duplicate/);
 assert.equal(s.invoices.length,1);
 assert.equal(s.payments.length,1);
 const nextMonth=op(s,'company.assign',{...request,due:'2027-01-06'});
 assert.equal(nextMonth.invoices.length,2);
 assert.equal(nextMonth.payments.length,2);
 assert.equal(nextMonth.companies[0].members.length,1);
});

test('a company with no price can be linked twice without duplicating the member',()=>{
 let {s,member}=withMember();
 s=op(s,'company.save',{name:'Startup',seats:3,minor:0});
 const id=s.companies[0].id;
 s=op(s,'company.assign',{id,member,paid:0});
 s=op(s,'company.assign',{id,member,paid:0});
 assert.deepEqual(s.companies[0].members,[member]);
 assert.equal(s.invoices.length,0);
 assert.equal(s.payments.length,0);
});
