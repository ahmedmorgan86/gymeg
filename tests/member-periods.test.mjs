// 24 December 2026: #1061 shipped the member card's terms list (item 2 of Ahmed's four renewals
// fixes) and merged without the tests that were written for it - `operations.test.mjs` and
// `e2e/screens.mjs` on main mention MemberPeriods nowhere. Published behaviour with no coverage is
// what breaks a month later with nobody watching, so the behaviour is pinned here.
//
// Two things are pinned, because two things can regress independently:
//   1. the data the card reads: a member who has already booked their next term has two terms, the
//      second one 'scheduled', and "ends" is the term they are in - not the last booked one;
//   2. the card actually renders that list, so the panel cannot go back to showing one date.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {displayExpiry,membershipPeriods,membershipSummary} from '../app/lib/membership-periods.ts';

const now='2026-10-17T10:00:00Z';
const op=(s,type,extra={},at=now)=>applyOperation(s,{type,branch:'main',...extra},at,'operator',randomUUID());

// A member on a 30-day plan from 17 Oct (ends 15 Nov), who then books their next term early.
function renewed(){let s=op(emptyState(),'member.save',{name:'Reserved member',phone:'',joined:'2026-09-01',expires:'2026-11-01'});
  s=op(s,'card.issue',{id:s.members[0].id});
  s=op(s,'plan.save',{name:'Monthly',days:30,visits:null,minor:10000});
  s=op(s,'plan.assign',{id:s.members[0].id,plan:s.plans[0].id,start:'2026-10-17',due:'2026-10-20',paid:0,method:'cash',startMode:'replaceCurrent',confirmReplace:true});
  s=op(s,'plan.assign',{id:s.members[0].id,plan:s.plans[0].id,start:'2026-10-20',due:'2026-10-20',paid:0,method:'cash'},'2026-10-17T10:00:00Z');
  return s;}

test('a booked next term is a second term, listed as scheduled',()=>{
  const s=renewed();const m=s.members[0];
  assert.equal(membershipPeriods(m).length,2,'the renewal adds a second term, it does not replace the first');
  const summ=membershipSummary(m,'2026-10-18');
  assert.equal(summ.terms.length,2);
  assert.equal(summ.terms[0].state,'current');
  assert.equal(summ.terms[1].state,'scheduled','the term that has not started yet reads as scheduled');
  assert.equal(summ.terms[1].start,'2026-11-16','it starts the day after the term in hand ends');
});

test('"ends" is the term the member is in, and the booked end is named separately',()=>{
  const s=renewed();const m=s.members[0];
  const summ=membershipSummary(m,'2026-10-18');
  assert.equal(summ.currentEnd,'2026-11-15');
  assert.equal(displayExpiry(m,'2026-10-18'),'2026-11-15','the card shows the end of the term they are in');
  assert.equal(summ.renewedTo,summ.terms[1].end,'the booked end is reported on its own, not as the expiry');
  assert.notEqual(summ.renewedTo,summ.currentEnd);
});

test('once the booked term starts it is the current one and nothing is left scheduled',()=>{
  const s=renewed();const m=s.members[0];
  const summ=membershipSummary(m,'2026-11-20');
  assert.equal(summ.terms[0].state,'ended');
  assert.equal(summ.terms[1].state,'current');
  assert.equal(summ.renewedTo,null,'there is no later booked end to report');
});

test('the member card renders the terms list, not a single date',()=>{
  const console_=readFileSync(new URL('../app/member-console.tsx',import.meta.url),'utf8');
  assert.match(console_,/import MemberPeriods from '\.\/member-periods'/, 'the card component is imported');
  assert.match(console_,/<MemberPeriods member=\{m\} today=\{dayAt\(now,p\.state\.settings\.timezone\)\}/, 'and rendered for the open member');
  const periods=readFileSync(new URL('../app/member-periods.tsx',import.meta.url),'utf8');
  assert.match(periods,/export default function MemberPeriods/);
  assert.match(periods,/scheduled/,'a reserved term is labelled as such');
  // The panel's own summary line, which is what the review saw: it prints every term, with the
  // scheduled one marked, instead of one expiry date.
  assert.match(console_,/summ\.terms\.map\(/,'the summary prints the whole list');
  assert.match(console_,/state==='scheduled'/,'and marks the booked term');
});
