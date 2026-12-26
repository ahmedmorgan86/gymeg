import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});

const {emptyState}=await import('../app/lib/domain.ts');
const {computeStoredSummary,deriveSummary}=await import('../app/lib/member-summary-model.ts');

// The members table is drawn from the stored projection (deriveSummary), not from memberSummary(),
// so the last booked end has to travel with the projection too. Without it the console row showed
// one date and the "renewed until" rule never fired, while the member card showed both (26 Dec 2026).

function stateWith(periods){
  const s=emptyState();
  const branch=s.branches[0].id;
  s.settings.timezone='Africa/Cairo';
  const member={id:'m-1',name:'Ahmed Morgan',phone:'+201000000000',joined:'2026-11-28',expires:periods[periods.length-1].end,branch,archived:false,demo:false,consent:false,membershipPeriods:periods};
  s.members=[member];
  return {s,member};
}

const now='2026-12-26T18:00:00.000Z';
const two=[{id:'p1',start:'2026-11-28',end:'2026-12-27',plan:null,visits:null,invoice:null,quotaMode:'sessions'},{id:'p2',start:'2026-12-28',end:'2027-01-26',plan:null,visits:null,invoice:null,quotaMode:'sessions'}];
const one=[two[0]];

test('the list projection carries the last booked end, so a renewed member shows both dates', () => {
  const {s,member}=stateWith(two);
  const stored=computeStoredSummary(s,member,now);
  const d=deriveSummary(stored,member,s.settings,now);
  assert.ok(d,'the projection answers for a member with a current period');
  assert.equal(d.period.end,'2026-12-27','the term they are in today');
  assert.equal(d.renewsUntil,'2027-01-26','the last booked end, which the row needs to name the renewal');
  assert.ok(d.renewsUntil>d.period.end,'the two-date rule in the console cell keys on exactly this');
});

test('a member with one period carries no second date', () => {
  const {s,member}=stateWith(one);
  const stored=computeStoredSummary(s,member,now);
  const d=deriveSummary(stored,member,s.settings,now);
  assert.ok(d);
  assert.equal(d.renewsUntil,d.period.end,'nothing booked after this term, so the row keeps one date');
});

test('the console cell reads the renewed date from the list summary', () => {
  const cell=readFileSync(new URL('../app/member-console.tsx',import.meta.url),'utf8');
  assert.match(cell,/x\.renewsUntil&&x\.period\?\.end&&x\.renewsUntil>x\.period\.end/,'the row shows both dates only when a later term is booked');
});
