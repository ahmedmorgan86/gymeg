import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workspace=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');

// A1: the honest state reaches the user and the retry storm stops.
test('an outage carries its own state, so the strip survives load() clearing error', () => {
  assert.match(workspace,/const \[serviceDown,setServiceDown\]=useState\(false\)/);
  // load() starts with setError(""); the strip must not depend on it.
  assert.match(workspace,/\{serviceDown&&<section role="alert"/);
});

test('the strip says the data shown is not current, in both languages, with one action', () => {
  assert.match(workspace,/الخدمة مش متاحة — البيانات المعروضة مش محدّثة/);
  assert.match(workspace,/Service unavailable — the data shown is not current/);
  assert.match(workspace,/className="button secondary" onClick=\{\(\)=>\{serviceRetryRef\.current=0;void load\(\);\}\}/);
});

test('retries climb 3.5s, 10s, 30s, 60s and then stop instead of looping', () => {
  assert.match(workspace,/const steps=\[3500,10000,30000,60000\]/);
  assert.match(workspace,/if\(index>=steps\.length\)return;/);
  assert.doesNotMatch(workspace,/setTimeout\(\(\)=>void load\(\),3500\)/);
  assert.doesNotMatch(workspace,/setTimeout\(\(\)=>void load\(\),4000\)/);
});

test('both the 503 answer and a transport failure enter the same state', () => {
  assert.match(workspace,/if\(response\.status===503\|\|data\.error==="unavailable"\)\{setServiceDown\(true\);/);
  assert.match(workspace,/\}catch\(e\)\{setServiceDown\(true\);/);
});

test('a success clears the state and the ladder', () => {
  assert.match(workspace,/const serviceOk=\(\)=>\{serviceRetryRef\.current=0;lastOkAtRef\.current=Date\.now\(\);setServiceDown\(false\);\}/);
  assert.equal((workspace.match(/serviceOk\(\);/g)??[]).length,2,'both success paths (unchanged and fresh packet)');
});

test('the attendance figure says it is not live, with the time of the last good poll', () => {
  assert.match(workspace,/\{serviceDown&&<em className="attendance-not-live"/);
  assert.match(workspace,/t\("مش مباشر","Not live"\)/);
  assert.match(workspace,/lastOkAtRef\.current\?t\(" — آخر تحديث "," — last update "\)/);
});

test('the pending count sits beside the attendance figure for as long as any kept item exists', () => {
  assert.match(workspace,/attendance-pending/);
  assert.match(workspace,/not recorded yet — they will be recorded as soon as the service returns/);
  // The Arabic here is the MSA line, not the Egyptian one this test was written against: the console
  // was unified to one voice (25 December), and the count beside the attendance figure is the point.
  assert.match(workspace,/لم يُسجّل بعد/);
});

test('the timers back off on the outage state only, and are restored on success', () => {
  // Two timers, two cadences, and one rule between them: while the service is down the reload waits
  // five minutes instead of two, and the shorter cadence comes back the moment the outage clears.
  // The attendance-only five-second poll this test also expected was folded into the same reload
  // (24 December), so there is one page-scoped timer left, and it keeps its dependency list.
  assert.match(workspace,/serviceDown\?300000:120000/, 'the reload backs off to five minutes on an outage');
  assert.doesNotMatch(workspace,/serviceDown\?120000:300000/, 'and never the other way round');
  assert.match(workspace,/\},\[page,branch,serviceDown\]\);/, 'the page-scoped timer re-arms on page, branch and outage');
  assert.match(workspace,/\},\[packet\?\.license\?\.mode,serviceDown\]\);/, 'the licence timer re-arms on the mode and the outage');
});
