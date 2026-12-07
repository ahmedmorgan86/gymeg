// One presence rule for every surface: manager console, presence API, member portal SQL, member view.
// The bug this locks down: the manager console counted a demo member and a stale open visit as present
// while the member page counted neither, so the same branch showed 2 in one screen and 1 in the other.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {emptyState}=await import('../app/lib/domain.ts');
const {presentMemberIds,latestPresentVisits}=await import('../app/lib/presence-rule.ts');
const {memberView}=await import('../app/lib/member-view.ts');
const {currentAttendance}=await import('../app/lib/attendance-presence.ts');
const {consoleIndex,receptionPolicy}=await import('../app/lib/member-console.ts');
const {readPortalOccupancy}=await import('../app/lib/member-portal-occupancy.ts');
const {splitState}=await import('../app/lib/entity-state.ts');

const now='2026-03-15T12:00:00.000Z',at=h=>'2026-03-15T'+(h.includes(':')?h+':00.000Z':h+':00:00.000Z');
const s=emptyState();
s.branches=[{id:'main',name:'Main'},{id:'b',name:'B'},{id:'c',name:'C'}];
const member=(id,branch,extra={})=>({id,branch,name:'Member '+id,joined:'2026-01-01',expires:'2026-12-31',archived:false,demo:false,phone:'+20100000000'+id.slice(1),...extra});
s.members=[
 member('m1','main'),                                  // normal, checked in
 member('m2','main',{demo:true}),                      // demo/test entry, checked in
 member('m3','main',{archived:true}),                  // archived, checked in
 member('m4','b'),                                     // other branch
 member('m5','main'),                                  // older open visit, newer closed visit
 member('m6','main'),                                  // visit dated in the future
 member('m7','main'),                                  // staff/manager member, checked in
];
let n=0;const visit=(m,branch,start,extra={})=>s.visits.push({id:'v'+(n++),member:m,branch,day:start.slice(0,10),at:start,method:'x',...extra});
visit('m1','main',at('11'));
visit('m2','main',at('11:05'));
visit('m3','main',at('11:06'));
visit('m4','b',at('11:10'));
visit('m5','main',at('09'),{leftAt:undefined});
visit('m5','main',at('10:30'),{leftAt:at('11:30')});
visit('m6','main',at('13'));
visit('m7','main',at('11:30'));

const minutes=receptionPolicy(s).autoExitMinutes;
// Shared rule: m1 normal, m2 demo, m7 staff-ish. m3 archived out, m4 other branch, m5 latest visit closed, m6 future clock.
const expected=new Set(['m1','m2','m7']);
const consolePresent=()=>consoleIndex(s,'main',now).filter(({summary})=>!!summary.current).map(({m})=>m.id).sort();

test('the shared rule returns exactly the present members of the branch',()=>{
 assert.deepEqual([...presentMemberIds(s,'main',now,minutes)].sort(),[...expected]);
 assert.deepEqual(latestPresentVisits(s,'main',now,minutes).map(v=>v.member).sort(),['m1','m2','m3','m7'],'the visit-level rule keeps the archived member visit; the member-level rule drops it');
 assert.deepEqual(presentMemberIds(s,'c',now,minutes),new Set(),'a branch with nobody present reports zero');
 assert.equal(presentMemberIds(s,'b',now,minutes).size,1,'another branch keeps its own member');
});

test('every surface agrees with the shared rule for the same branch and moment',()=>{
 assert.deepEqual(consolePresent(),[...expected].sort(),'manager console');
 assert.deepEqual(currentAttendance(s,'main',now).map(x=>x.member.id).sort(),[...expected].sort(),'presence API');
 assert.equal(memberView(s,'m1','main',now).occupancy,expected.size,'member page (viewer is present himself)');
 assert.equal(memberView(s,'m4','b',now).occupancy,1,'member page from another branch');
 assert.equal(currentAttendance(s,'c',now).length,0,'presence API, empty branch');
});

test('member portal SQL counts the same rows as the shared rule',async()=>{
 const db=await bootstrapDb();
 const {metadata,entities}=splitState(s);
 await db.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,1,$3)',['PC',JSON.stringify(metadata),now]);
 for(const e of entities)await db.query('INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) VALUES($1,$2,$3,$4,$5,$6)',['PC',e.collection,e.entity_id,e.position,e.branch,JSON.stringify(e.payload)]);
 const scope=(o,work)=>db.transaction(async c=>{await c.query("SELECT set_config('app.gym_owner',$1,true)",[o]);return work({query:(sql,p)=>c.query(sql,p)});});
 const main=await readPortalOccupancy(scope,{owner:'PC',branch:'main',now,autoExitMinutes:minutes});
 assert.equal(main.status,'ok');
 assert.equal(main.occupancy,expected.size,'member portal SQL');
 const other=await readPortalOccupancy(scope,{owner:'PC',branch:'c',now,autoExitMinutes:minutes});
 assert.equal(other.occupancy,0,'empty branch in SQL');
 await db.close();
});

test('demo member present is counted, archived member present is not, in every surface',()=>{
 assert.ok(presentMemberIds(s,'main',now,minutes).has('m2'),'demo member with an open visit is physically there');
 assert.ok(!presentMemberIds(s,'main',now,minutes).has('m3'),'archived member is never present');
 assert.ok(consolePresent().includes('m2')&&!consolePresent().includes('m3'),'manager console follows the same two rules');
});
