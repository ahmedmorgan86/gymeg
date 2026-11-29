import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {presentFromRows,stillPresent}=await import('../app/lib/present-from-open.ts');
const {presentVisits}=await import('../app/lib/member-view.ts');
const {club,NOW}=await import('./hot-ops-fixture.mjs');
const ids=l=>l.map(v=>v.id).sort();
// what the server loads: every visit (with leftAt) of the branch, only of members that have an open visit
const loaded=(s,branch)=>{const open=new Set(s.visits.filter(v=>v.branch===branch&&!v.leftAt).map(v=>v.member));return s.visits.filter(v=>v.branch===branch&&open.has(v.member));};
test('presentFromRows over only the open members equals presentVisits over the full state (60 seeded clubs, both branches, 5 clocks), incl. older open + newer closed visits',()=>{
  let compared=0,nonEmpty=0;
  for(let seed=1;seed<=60;seed++){
    const s=club(seed);
    for(const branch of ['a','b'])for(const shift of [0,-45,45,200,-1000]){
      const now=new Date(Date.parse(NOW)+shift*60000).toISOString(),minutes=s.settings.reception?.autoExitMinutes??120;
      const full=presentVisits(s,branch,now),lazy=presentFromRows(loaded(s,branch),now,minutes);
      assert.deepEqual(ids(lazy),ids(full),`seed ${seed} ${branch} ${shift}`);compared++;if(full.length)nonEmpty++;
    }
  }
  assert.ok(compared>=600);assert.ok(nonEmpty>0,'fixtures produce present members');
});
test('future-dated, expired, superseded and closed visits are not present; one row per member',()=>{
  const now='2026-03-15T12:00:00.000Z';
  const rows=[{id:'f',member:'m1',at:'2026-03-15T13:00:00.000Z'},{id:'old',member:'m2',at:'2026-03-15T08:00:00.000Z'},
   {id:'x1',member:'m3',at:'2026-03-15T11:00:00.000Z'},{id:'x2',member:'m3',at:'2026-03-15T11:30:00.000Z'},
   {id:'s1',member:'m5',at:'2026-03-15T10:00:00.000Z'},{id:'s2',member:'m5',at:'2026-03-15T11:00:00.000Z',leftAt:'2026-03-15T11:20:00.000Z'},
   {id:'ok',member:'m4',at:'2026-03-15T11:59:00.000Z',activeAt:'2026-03-15T11:59:30.000Z'}];
  assert.deepEqual(ids(presentFromRows(rows,now,120)),['ok','x2']);
  assert.deepEqual(presentFromRows([],now,120),[]);
});
test('stillPresent only removes visits that crossed the auto-exit window or start in the future, never adds',()=>{
  const l=[{id:'a',member:'m',at:'2026-03-15T10:00:00.000Z'},{id:'b',member:'n',at:'2026-03-15T11:30:00.000Z'},{id:'c',member:'o',at:'2026-03-15T12:30:00.000Z'}];
  assert.deepEqual(stillPresent(l,'2026-03-15T12:00:00.000Z',120).map(v=>v.id),['b']);
  assert.deepEqual(stillPresent(l,'2026-03-15T11:00:00.000Z',120).map(v=>v.id),['a']);
});
