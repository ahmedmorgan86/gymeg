// The member summary's horizon is a club day. It used to be derived by slicing the instant to UTC,
// which is a day early between midnight and 2am in Cairo - exactly when a gym closes the till.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState} from '../app/lib/domain.ts';
import {computeStoredSummary} from '../app/lib/member-summary-model.ts';

test('at 00:30 Cairo the horizon is yesterday in Cairo, not the UTC day before',()=>{
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'}];
  s.settings={...s.settings,timezone:'Africa/Cairo'};
  const m={id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'};
  s.members=[m];
  // 22:30 UTC on 1 January is 00:30 on 2 January in Cairo (UTC+2 in winter).
  const at='2026-01-01T22:30:00.000Z';
  const summary=computeStoredSummary(s,m,at);
  assert.equal(summary.horizon,'2026-01-01','Cairo has already turned the day; the horizon follows Cairo');
});

test('and at midday it is the same day either way',()=>{
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'}];
  s.settings={...s.settings,timezone:'Africa/Cairo'};
  const m={id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'};
  s.members=[m];
  const summary=computeStoredSummary(s,m,'2026-01-02T10:00:00.000Z');
  assert.equal(summary.horizon,'2026-01-01');
});
