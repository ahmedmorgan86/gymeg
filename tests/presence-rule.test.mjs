import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {visitStillPresent}=await import('../app/lib/presence-rule.ts');const {presentVisits,memberView}=await import('../app/lib/member-view.ts');const {memberDashboard}=await import('../app/lib/member-dashboard.ts');const {currentAttendance}=await import('../app/lib/attendance-presence.ts');const {emptyState}=await import('../app/lib/domain.ts');const {passCode}=await import('../app/lib/pass-code.ts');
const T=h=>Date.parse('2026-03-15T'+h+':00.000Z');
test('shared presence rule: open, started, inside the window',()=>{
 const v={at:'2026-03-15T10:00:00.000Z'};
 assert.equal(visitStillPresent(v,T('11:59'),120),true);
 assert.equal(visitStillPresent(v,T('12:00'),120),false);
 assert.equal(visitStillPresent(v,T('09:00'),120),false,'future visit is not present');
 assert.equal(visitStillPresent({...v,leftAt:'2026-03-15T10:30:00.000Z'},T('10:40'),120),false);
 assert.equal(visitStillPresent({...v,activeAt:'2026-03-15T11:00:00.000Z'},T('12:30'),120),true,'activeAt wins');
});
test('manager list, member count and member own presence agree for every window',()=>{
 const s=emptyState(),b=s.branches[0].id;s.members=['a','b','c'].map(id=>({id,branch:b,name:id,phone:'0',joined:'2026-01-01',expires:'2026-12-27',card:'AM-'+id}));
 s.visits.push({id:'1',member:'a',branch:b,day:'2026-03-15',at:'2026-03-15T09:00:00.000Z',method:'x'},{id:'2',member:'b',branch:b,day:'2026-03-15',at:'2026-03-15T11:00:00.000Z',method:'x'},{id:'3',member:'c',branch:b,day:'2026-03-15',at:'2026-03-15T11:30:00.000Z',leftAt:'2026-03-15T11:45:00.000Z',method:'x'});
 for(const mins of [30,60,120,600])for(const now of ['2026-03-15T11:10:00.000Z','2026-03-15T11:50:00.000Z','2026-03-15T13:30:00.000Z','2026-03-15T20:00:00.000Z']){
  s.settings.reception={...s.settings.reception,autoExitMinutes:mins};
  const list=currentAttendance(s,b,now).map(x=>x.member.id).sort(),count=memberView(s,'a',b,now).occupancy;
  assert.equal(count,list.length,mins+' '+now);assert.equal(presentVisits(s,b,now).length,list.length);
  for(const id of ['a','b','c'])assert.equal(memberDashboard(memberView(s,id,b,now)).present,list.includes(id),id+' '+mins+' '+now);
 }
});
test('pass code: one normalized source; pass and card components use it for QR, barcode and printed text',()=>{
 assert.equal(passCode({card:' am-12345 '}),'AM-12345');assert.equal(passCode({}),'');
 for(const f of ['../app/member/member-digital-pass.tsx','../app/cards.tsx']){const src=readFileSync(new URL(f,import.meta.url),'utf8');assert.match(src,/passCode\(member\)/);}
 assert.doesNotMatch(readFileSync(new URL('../app/member/member-digital-pass.tsx',import.meta.url),'utf8'),/member\.card/);
});
