// One source for the club's name: the account's own club record, not the name a
// club once typed into its settings. /clubs already shows the account's name, so
// the workspace title must agree with it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {packet}=await import('../app/lib/workspace-packet.ts');
const {club}=await import('./hot-ops-fixture.mjs');
const license={mode:'perpetual',status:'active',starts_at:'2026-01-01T00:00:00Z',ends_at:null,maintenance_until:null};
const ctx=(extra={})=>({owner:'A',tenantId:'t-A',role:'owner',branches:null,license,user:{userId:'staff',displayName:'tester'},...extra});
const build=(extra)=>packet({state:club(3),revision:1},ctx(extra));

test('the account club name wins over the name stored in the club settings', () => {
  const state=club(3);
  const named=build({name:'GymEG Rehearsal'});
  assert.equal(named.clubName,'GymEG Rehearsal');
  assert.notEqual(named.clubName,state.settings.name,'the fixture still has its own stored name');
});

test('a club with no account name keeps the name it stored', () => {
  const state=club(3);
  assert.equal(build({}).clubName,state.settings.name);
  assert.equal(build({name:'   '}).clubName,state.settings.name);
});
