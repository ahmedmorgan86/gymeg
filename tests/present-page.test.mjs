import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
const db=globalThis.__hotDb=await bootstrapDb();
registerHooks({
  resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},
  load(url,ctx,next){if(url.endsWith('/app/lib/database.ts'))return{format:'module',shortCircuit:true,source:`export const getPool=()=>({connect:async()=>({query:(sql,v)=>globalThis.__hotDb.query(sql,v),release(){}})});export const isFirebaseConfigured=()=>false;`};return next(url,ctx);}
});
const {persistSpace}=await import('../app/lib/entity-store.ts');
const {splitState}=await import('../app/lib/entity-state.ts');
const {fixture}=await import('./member-summary-fixture.mjs');
const strip=x=>JSON.parse(JSON.stringify(x));
async function seed(owner,state){
  state=structuredClone(state);const op=state.visits.filter(v=>v.member==='plain'&&!v.leftAt);for(const v of op.slice(1))v.leftAt=v.day+'T23:00:00.000Z'; // one open visit per member
  const {metadata,entities}=splitState(state);
  await db.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,5,$3)',[owner,JSON.stringify({...metadata,_entityStorage:1,_activityArchive:1}),'x']);
  for(const e of entities)await db.query('INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) VALUES($1,$2,$3,$4,$5,$6)',[owner,e.collection,e.entity_id,e.position,e.branch,JSON.stringify(e.payload)]);
}
async function current(owner){const r=await db.query("SELECT collection,payload FROM gymos.gym_entities WHERE owner_id=$1 ORDER BY position,entity_id",[owner]);const s=fixture();const by=c=>r.rows.filter(x=>x.collection===c).map(x=>x.payload);s.members=by('members');s.visits=by('visits');s.payments=by('payments');s.invoices=by('invoices');return s;}
const {readOpenVisits}=await import('../app/lib/open-visits-page.ts');
const {checkinProfile,checkinProfileFromOpen,checkinPick,openNow,consumedMap}=await import('../app/lib/checkin-profile.ts');
const scope=(o,work)=>db.transaction(async c=>{await c.query("SELECT set_config('app.gym_owner',$1,true)",[o]);return work(c);});
let sd=11;const rnd=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/2**32;};const pick=a=>a[Math.floor(rnd()*a.length)];
const {readPresentVisits}=await import('../app/lib/present-page.ts');
const {presentVisits}=await import('../app/lib/member-view.ts');
test('readPresentVisits == presentVisits over the full state (older open + newer closed, future, expired, activeAt), per branch; reads only the open members',async()=>{
  const NOW=Date.parse('2026-03-14T12:00:00.000Z'),now=new Date(NOW).toISOString();
  const s=fixture();s.visits=[];s.payments=[];s.invoices=[];s.generation='v1';let n=0;
  for(const m of s.members){for(let k=0;k<6;k++){
    const at=new Date(NOW+Math.floor((rnd()-.55)*400*60000)).toISOString(),open=rnd()<.4;
    s.visits.push({id:'v'+n++,member:m.id,branch:m.branch,day:at.slice(0,10),at,...(rnd()<.3?{activeAt:new Date(Date.parse(at)+Math.floor(rnd()*60000)).toISOString()}:{}),...(open?{}:{leftAt:new Date(Date.parse(at)+600000).toISOString()})});}}
  // one open visit per member is a store invariant (gym_visit_one_open): close all but the first open one per member
  const seen=new Set();for(const v of s.visits)if(!v.leftAt){if(seen.has(v.member))v.leftAt=v.at;else seen.add(v.member);}
  await seed('P1',s);const cur=await current('P1');let present=0;
  for(const branch of [...new Set(cur.members.map(m=>m.branch))]){
    const minutes=cur.settings?.reception?.autoExitMinutes??120,full=presentVisits(cur,branch,now),r=await readPresentVisits(scope,{owner:'P1',branch,now,autoExitMinutes:minutes});
    assert.equal(r.status,'ok');assert.deepEqual(r.present.map(v=>v.id).sort(),full.map(v=>v.id).sort(),branch);present+=full.length;
  }
  assert.ok(present>0,'some members are present');
  const e=await readPresentVisits(scope,{owner:'P1',branch:'no-such-branch',now,autoExitMinutes:120});assert.deepEqual(e.present,[]);
  await assert.rejects(()=>readPresentVisits(scope,{owner:'P1',branch:'x',now:'nope',autoExitMinutes:120}),RangeError);
});
