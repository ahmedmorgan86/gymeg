// The gate must run every spec that exists, and the ones it does not run must be named out loud.
//
// On 2026-12-22 the e2e gate named five spec files in `test:public` and one in `test:app`. Thirteen
// existed. Six were named nowhere: two of them were failing at the time and nobody knew, because a
// test that does not run cannot go red. The list did not fail when the sixth file was added; it
// just kept covering less of the directory while the gate stayed green.
//
// These tests are the tripwire for that class of defect. They fail when a spec exists that no gate
// script runs, when the recorded exclusions go stale, and when the workflow stops calling the
// script this file is checking. `npm test` runs every tests/*.test.mjs, so this runs on every push.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {allSpecs, publicSpecs, appSpecs, uncovered, specsDir, APP_SPEC, BACKEND_SPECS} from '../tests/e2e/specs-for-gate.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const gateWorkflow = readFileSync(resolve(root, '.github/workflows/merge-gate.yml'), 'utf8');

test('every spec in tests/e2e/specs is either run by the gate or recorded as not running', () => {
  // A spec also counts as run when the workflow names it in its own step, which is how the two
  // backend-dependent suites run in the live job.
  const run = new Set([...publicSpecs(), ...appSpecs(), ...BACKEND_SPECS.filter((file) => gateWorkflow.includes(file))]);
  const recorded = new Set(uncovered().map((entry) => entry.file));
  const orphans = allSpecs().filter((file) => !run.has(file) && !recorded.has(file));
  assert.deepEqual(orphans, [], `specs that no gate script runs and nothing records: ${orphans.join(', ')}`);
});

test('the suites excluded by name exist and are still run by the live job', () => {
  // The signed-in suite runs through `npm run test:app`; the backend suite is named in its own
  // step. Either way, an excluded spec has to be reachable from the workflow, or it is a spec that
  // nothing runs - the exact defect this file exists for.
  assert.ok(existsSync(resolve(specsDir, APP_SPEC)), `${APP_SPEC} is named in specs-for-gate.mjs but does not exist`);
  assert.match(gateWorkflow, /npm run test:app/, `${APP_SPEC} is excluded from the local build but nothing runs test:app`);
  for (const file of BACKEND_SPECS) {
    assert.ok(existsSync(resolve(specsDir, file)), `${file} is named in specs-for-gate.mjs but does not exist`);
    assert.ok(gateWorkflow.includes(file), `${file} is excluded from the local build but merge-gate.yml no longer runs it`);
  }
  assert.deepEqual(appSpecs(), [APP_SPEC]);
});

test('no recorded exclusion is stale', () => {
  for (const entry of uncovered()) {
    assert.ok(existsSync(resolve(specsDir, entry.file)), `uncovered.json names a spec that does not exist: ${entry.file}`);
    assert.ok(entry.why && entry.why.length > 20, `uncovered.json entry needs a real reason: ${entry.file}`);
    assert.ok(entry.since, `uncovered.json entry needs a date: ${entry.file}`);
  }
});

test('a recorded exclusion expires, so the debt cannot sit there forever', () => {
  // Fourteen days is long enough to fix or delete a spec and short enough that it cannot be
  // forgotten. The date in the entry is the day it was recorded.
  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const expired = uncovered().filter((entry) => {
    const since = Date.parse(entry.since);
    return Number.isFinite(since) && now - since > 14 * DAY;
  });
  assert.deepEqual(expired.map((entry) => entry.file), [], 'these specs have been outside the gate for more than 14 days: run them or delete them');
});

test('the exclusions are visible in the run, not silent', () => {
  const excluded = uncovered().length;
  assert.ok(
    excluded < allSpecs().length,
    `every spec is excluded (${excluded} of ${allSpecs().length}); the gate would run nothing`,
  );
});

test('the merge gate still runs the script this test guards', () => {
  assert.match(gateWorkflow, /npm run test:public/, 'merge-gate.yml no longer calls npm run test:public');
  assert.match(gateWorkflow, /npm run test:app/, 'merge-gate.yml no longer calls npm run test:app');
});
