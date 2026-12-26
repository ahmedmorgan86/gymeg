// The maintenance switch must never be the reason the site goes down.
//
// Design decision 26 December 2026: the flag is read in proxy.ts, which today touches no database,
// so a read that throws, hangs or returns an unexpected shape has to mean "the site is up". These
// are the cases that would take gymeg.com offline if they went the other way.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';

const {maintenanceState, resetMaintenanceCache, setMaintenanceReader} = await import('../app/lib/maintenance-mode.ts');

beforeEach(() => { resetMaintenanceCache(); setMaintenanceReader(null); });

test('a broken or unanswered read fails open', async () => {
  setMaintenanceReader(async () => { throw new Error('database down'); });
  const state = await maintenanceState(0);
  assert.equal(state.on, false, 'a broken read is not a maintenance window');
});

test('the flag is on only when the row says exactly true', async () => {
  setMaintenanceReader(async () => ({on: true, since: '2026-12-26T19:00:00.000Z', by: 'owner-1'}));
  assert.equal((await maintenanceState(0)).on, true);
  resetMaintenanceCache();
  setMaintenanceReader(async () => ({on: false}));
  assert.equal((await maintenanceState(0)).on, false);
});

test('the answer is reused inside the window, so the hot path is not a query per request', async () => {
  let reads = 0;
  setMaintenanceReader(async () => { reads += 1; return {on: false}; });
  await maintenanceState(1000);
  await maintenanceState(1000 + 4000);
  assert.equal(reads, 1, 'one read inside the five second window');
  await maintenanceState(1000 + 6000);
  assert.equal(reads, 2, 'and a fresh read once the window has passed');
});

test('an unexpected payload shape is read as off', async () => {
  const state = await maintenanceState(999999);
  assert.equal(state.on, false, 'a payload without the flag is not a maintenance window');
});

test('only the owner passes while the switch is on', async () => {
  const {maintenanceBlocks} = await import('../app/lib/maintenance-mode.ts');
  const on = {on: true, since: '2026-12-26T19:00:00.000Z', by: 'owner-1'};
  assert.equal(maintenanceBlocks(on, 'owner'), false, 'the owner keeps the console');
  for (const role of ['manager', 'reception', 'coach', 'support']) {
    assert.equal(maintenanceBlocks(on, role), true, `${role} is refused while maintenance is on`);
  }
  const off = {on: false};
  for (const role of ['owner', 'manager', 'reception', 'coach']) {
    assert.equal(maintenanceBlocks(off, role), false, 'with the switch off nobody is refused');
  }
});
