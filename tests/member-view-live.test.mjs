import {test} from 'node:test';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {memberView}=await import('../app/lib/member-view.ts');const {emptyState}=await import('../app/lib/domain.ts');
function fixture(){const s=emptyState();const b=s.branches[0].id;s.members=['a','b'].map(id=>({id,branch:b,name:id,phone:'0',joined:'2026-01-01',expires:'2026-12-27',card:id==='a'?'AM-12345':'AM-99999'}));return {s,b};}
test('member view follows the live present count and exposes the club auto-exit window',()=>{
 const {s,b}=fixture(),now='2026-03-15T12:00:00.000Z';
 const V=(member,at,leftAt)=>s.visits.push({id:'v'+s.visits.length,member,branch:b,day:at.slice(0,10),at,leftAt,method:'x'});
 V('a','2026-03-15T11:30:00.000Z');V('b','2026-03-15T11:40:00.000Z');
 assert.equal(memberView(s,'a',b,now).occupancy,2);
 assert.equal(memberView(s,'a',b,now).autoExitMinutes,120);
 s.visits[1].leftAt='2026-03-15T11:50:00.000Z';
 assert.equal(memberView(s,'a',b,now).occupancy,1);
 assert.equal(memberView(s,'a',b,'2026-03-15T13:31:00.000Z').occupancy,0);
 s.settings.reception={...s.settings.reception,autoExitMinutes:30};
 assert.equal(memberView(s,'a',b,now).autoExitMinutes,30);assert.equal(memberView(s,'a',b,now).occupancy,0);
 s.members[0].card='AM-55555';assert.equal(memberView(s,'a',b,now).member.card,'AM-55555');
});

// The member app drew the end of the last booked period, not the end of the period the member is
// in: one member read 17/03/2027 in the app while the club read 16/01/2027 for the same person,
// and the days-remaining figure beside it was counted from 16/01. The stored `Member.expires` is
// the last booked period on purpose - `member.renew` starts the next period from it - so the view
// carries the period the member is in, and keeps the stored value under its own name.
test('the member view reports the period the member is in, and keeps the last booked end',()=>{
 const {s,b}=fixture();
 s.members[0].membershipPeriods=[
  {id:'p-current',plan:null,start:'2026-12-18',end:'2027-01-16',visits:null},
  {id:'p-booked',plan:null,start:'2027-01-17',end:'2027-03-17',visits:null},
 ];
 s.members[0].expires='2027-03-17'; // what syncMembership stores: the last booked end
 const view=memberView(s,'a',b,'2026-12-22T09:00:00.000Z');
 assert.equal(view.member.expires,'2027-01-16','the app must show the period the member is in');
 assert.equal(view.member.storedExpires,'2027-03-17','the last booked end is still reported, under its own name');
 assert.equal(view.membership.current?.end,'2027-01-16');
 assert.deepEqual(view.membership.periods.map(p=>p.id),['p-current','p-booked'],'both periods reach the app');
});

test('a member with no periods keeps the stored end',()=>{
 const {s,b}=fixture();
 const view=memberView(s,'a',b,'2026-03-15T12:00:00.000Z');
 assert.equal(view.member.expires,'2026-12-27');
 assert.equal(view.member.storedExpires,'2026-12-27');
});
