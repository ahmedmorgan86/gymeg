import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';import {branchTotals,branchTotalsSum} from '../app/lib/branch-totals.ts';
const now='2026-12-06T10:00:00Z',today='2026-12-06';
const op=(s,type,data={})=>applyOperation(s,typeof type==='string'?{type,branch:'main',...data}:{branch:'main',...type},now,'QA',randomUUID);

function club(){
 let s=emptyState();
 s=op(s,'branch.add',{name:'Smouha'});
 const second=s.branches.at(-1).id;
 s=op(s,'plan.save',{name:'Standard 800',days:30,visits:null,minor:80000});
 const plan=s.plans[0].id;
 // main: one active member, one ending in 3 days
 s=op(s,'member.save',{name:'Synthetic Active',joined:'2026-12-01',expires:'2026-12-30'});
 s=op(s,'member.save',{name:'Synthetic Ending',joined:'2026-11-01',expires:'2026-12-09'});
 // second branch: one member with an unpaid invoice
 s=op(s,{type:'member.save',name:'Synthetic Other',joined:'2026-12-01',expires:'2026-12-30',branch:second});
 return {s,second,plan};
}

test('the consolidated view counts each branch on its own and totals them',()=>{
 const {s,second}=club();
 const rows=branchTotals(s,today);
 assert.equal(rows.length,2);
 const main=rows.find(r=>r.id==='main'),other=rows.find(r=>r.id===second);
 assert.equal(main.members,2);
 assert.equal(other.members,1);
 assert.equal(main.active,2);
 assert.equal(main.expiring,1);
 const total=branchTotalsSum(rows);
 assert.equal(total.members,main.members+other.members);
 assert.equal(total.expiring,main.expiring+other.expiring);
 assert.equal(total.dues,main.dues+other.dues);
});

test('dues and today collections are per branch, and a voided invoice never counts',()=>{
 const {s,second}=club();
 const member=s.members.find(m=>m.branch===second).id;
 const withAddon=op(s,'addon.save',{name:'ساونا',category:'sauna',minor:45000,branch:second});
 const sold=op(withAddon,'addon.sell',{id:withAddon.addons[0].id,member,paid:20000,method:'cash',branch:second});
 let rows=branchTotals(sold,today);
 const other=rows.find(r=>r.id===second),main=rows.find(r=>r.id==='main');
 assert.equal(other.dues,25000);
 assert.equal(other.collected,20000);
 assert.equal(main.dues,0);
 assert.equal(main.collected,0);
 // a second, unpaid invoice on the same branch adds to its dues; voiding it takes them away
 const unpaid=op(sold,'addon.sell',{id:withAddon.addons[0].id,member,paid:0,branch:second});
 assert.equal(branchTotals(unpaid,today).find(r=>r.id===second).dues,70000);
 const voided=op(unpaid,'invoice.void',{id:unpaid.invoices.at(-1).id,reason:'synthetic',branch:second});
 assert.equal(branchTotals(voided,today).find(r=>r.id===second).dues,25000);
});
