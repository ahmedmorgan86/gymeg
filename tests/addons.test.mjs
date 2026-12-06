import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';import {validateBackup} from '../app/lib/backup.ts';
const now='2026-12-06T10:00:00Z',op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'QA',randomUUID);

test('the extra catalogue keeps its own price list and refuses a zero price or unknown category',()=>{
 let s=op(emptyState(),'addon.save',{name:'حمام سباحة — دخول',category:'pool',minor:7500});
 assert.equal(s.addons.length,1);assert.equal(s.addons[0].minor,7500);assert.equal(s.addons[0].category,'pool');
 assert.throws(()=>op(s,'addon.save',{name:'Free sauna',category:'sauna',minor:0}));
 assert.throws(()=>op(s,'addon.save',{name:'',category:'sauna',minor:100}));
 s=op(s,'addon.save',{name:'جلسة تأهيل',category:'rehab',minor:20000});
 assert.equal(s.addons.length,2);
 const unknown=op(s,'addon.save',{name:'مدرب خاص',category:'nonsense',minor:5000});
 assert.equal(unknown.addons.at(-1).category,'other');
 s=op(s,'addon.archive',{id:s.addons[0].id});
 assert.equal(s.addons[0].archived,true);
 assert.throws(()=>op(s,'addon.archive',{id:'missing'}));
 assert.doesNotThrow(()=>validateBackup(s));
});

test('selling an extra writes its own invoice line at the catalogue price, never the membership price',()=>{
 let s=op(emptyState(),'plan.save',{name:'Standard 800',days:30,visits:null,minor:80000});
 s=op(s,'member.save',{name:'Synthetic Member',joined:'2026-12-01',expires:'2027-01-01'});
 const member=s.members[0].id;
 s=op(s,'addon.save',{name:'ساونا — 10 جلسات',category:'sauna',minor:45000});
 const addon=s.addons[0].id;
 s=op(s,'addon.sell',{id:addon,member,paid:20000,method:'cash'});
 const invoice=s.invoices.at(-1);
 assert.equal(invoice.title,'ساونا — 10 جلسات');
 assert.equal(invoice.total,45000);
 assert.equal(invoice.addon,addon);
 assert.equal(invoice.allocations.length,1);
 assert.equal(invoice.allocations[0].minor,20000);
 assert.equal(s.payments.at(-1).minor,20000);
 assert.equal(s.payments.at(-1).member,member);
 assert.doesNotThrow(()=>validateBackup(s));
});

test('an archived extra, a foreign member and an overpayment are all refused',()=>{
 let s=op(emptyState(),'member.save',{name:'Synthetic Member',joined:'2026-12-01',expires:'2027-01-01'});
 const member=s.members[0].id;
 s=op(s,'addon.save',{name:'خطة تغذية',category:'nutrition',minor:30000});
 const addon=s.addons[0].id;
 assert.throws(()=>op(s,'addon.sell',{id:addon,member,paid:30001,method:'cash'}));
 assert.throws(()=>op(s,'addon.sell',{id:addon,member:'missing',paid:0}));
 s=op(s,'addon.archive',{id:addon});
 assert.throws(()=>op(s,'addon.sell',{id:addon,member,paid:0}));
 assert.equal(s.invoices.length,0);
});

const opAt=(s,type,data,stamp)=>applyOperation(s,{type,branch:'main',...data},stamp,'QA',randomUUID);

test('an accidental double press of the same extra sells once, and a real second sale still sells',()=>{
 let s=op(emptyState(),'member.save',{name:'Synthetic Member',joined:'2026-12-01',expires:'2027-01-01'});
 const member=s.members[0].id;
 s=op(s,'addon.save',{name:'حمام سباحة — دخول',category:'pool',minor:7500});
 const addon=s.addons[0].id;
 const sale={id:addon,member,paid:7500,method:'cash'};
 s=opAt(s,'addon.sell',sale,'2026-12-06T10:00:00Z');
 assert.equal(s.invoices.length,1);assert.equal(s.payments.length,1);
 assert.throws(()=>opAt(s,'addon.sell',sale,'2026-12-06T10:00:40Z'),/duplicate/);
 assert.equal(s.invoices.length,1);assert.equal(s.payments.length,1);
 s=opAt(s,'addon.sell',{...sale,paid:0},'2026-12-06T10:01:00Z');
 assert.equal(s.invoices.length,2);
 s=opAt(s,'addon.sell',sale,'2026-12-06T10:05:00Z');
 assert.equal(s.invoices.length,3);
 assert.equal(s.payments.length,2);
 assert.doesNotThrow(()=>validateBackup(s));
});
