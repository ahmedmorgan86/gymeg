import test from 'node:test';
import assert from 'node:assert/strict';
import { decideHarnessGate, SUITE_STEP, BROWSER_JOB } from '../scripts/harness-gate-decision.mjs';

const job = (steps) => [{ name: BROWSER_JOB, status: 'completed', conclusion: 'cancelled', steps }];
const ran = { name: SUITE_STEP, conclusion: 'success' };
const skipped = { name: SUITE_STEP, conclusion: 'skipped' };

test('no run yet means wait', () => {
  assert.equal(decideHarnessGate({}).decision, 'wait');
});

test('a run still going means wait', () => {
  assert.equal(decideHarnessGate({ run: { status: 'in_progress', conclusion: null } }).decision, 'wait');
});

test('a green harness passes the gate', () => {
  const r = decideHarnessGate({ run: { status: 'completed', conclusion: 'success', run_attempt: 1 }, jobs: job([ran]) });
  assert.equal(r.decision, 'pass');
});

test('a harness whose suite ran and failed still fails the gate', () => {
  const r = decideHarnessGate({
    run: { status: 'completed', conclusion: 'failure', run_attempt: 1 },
    jobs: job([{ name: SUITE_STEP, conclusion: 'failure' }]),
  });
  assert.equal(r.decision, 'fail');
  assert.match(r.reason, /concluded 'failure'/);
});

test('a harness cancelled before the suite ran is re-run once, not failed', () => {
  const r = decideHarnessGate({ run: { status: 'completed', conclusion: 'cancelled', run_attempt: 1 }, jobs: job([skipped]) });
  assert.equal(r.decision, 'rerun');
});

test('cancelled then green passes on the second attempt', () => {
  const r = decideHarnessGate({ run: { status: 'completed', conclusion: 'success', run_attempt: 2 }, jobs: job([ran]) });
  assert.equal(r.decision, 'pass');
});

test('cancelled twice fails: the gate never passes a harness that did not run', () => {
  const r = decideHarnessGate({ run: { status: 'completed', conclusion: 'cancelled', run_attempt: 2 }, jobs: job([skipped]) });
  assert.equal(r.decision, 'fail');
  assert.match(r.reason, /without running the suite/);
});

test('a harness that ended before any job reported is re-run, not failed', () => {
  const r = decideHarnessGate({ run: { status: 'completed', conclusion: 'failure', run_attempt: 1 }, jobs: [] });
  assert.equal(r.decision, 'rerun');
});
