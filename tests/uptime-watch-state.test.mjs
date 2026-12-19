import assert from 'node:assert/strict';
import test from 'node:test';
import {decideNext} from '../infra/uptime/state.mjs';

const THROTTLE = 30 * 60_000;
const empty = {fails: 0, alerting: false, lastAlertAt: 0};

test('a healthy run after a container restart stays silent', () => {
  // The restart case: the state file is empty even though the site was never down.
  assert.equal(decideNext(empty, {bad: false, now: 1000, throttleMs: THROTTLE}).action, 'none');
  assert.equal(decideNext(undefined, {bad: false, now: 1000, throttleMs: THROTTLE}).action, 'none');
});

test('three healthy runs produce no message at all', () => {
  let state = empty;
  for (const now of [1000, 2000, 3000]) {
    const step = decideNext(state, {bad: false, now, throttleMs: THROTTLE});
    assert.equal(step.action, 'none');
    state = step.state;
  }
});

test('a failure is announced once, on the transition, not every cycle', () => {
  let state = empty;
  let step = decideNext(state, {bad: true, now: 1000, throttleMs: THROTTLE});
  assert.equal(step.action, 'none', 'one bad check is not an episode');
  state = step.state;
  step = decideNext(state, {bad: true, now: 2000, throttleMs: THROTTLE});
  assert.equal(step.action, 'alert');
  state = step.state;
  for (const now of [3000, 4000, 5000]) {
    step = decideNext(state, {bad: true, now, throttleMs: THROTTLE});
    assert.equal(step.action, 'none', 'still down is not a new episode');
    state = step.state;
  }
});

test('recovery is announced once, then silence', () => {
  let state = {fails: 2, alerting: true, lastAlertAt: 2000};
  let step = decideNext(state, {bad: false, now: 3000, throttleMs: THROTTLE});
  assert.equal(step.action, 'recover');
  state = step.state;
  assert.equal(state.alerting, false);
  for (const now of [4000, 5000]) assert.equal(decideNext(state, {bad: false, now, throttleMs: THROTTLE}).action, 'none');
});

test('a flapping server gives one pair per episode, not a pair every cycle', () => {
  let state = empty;
  const actions = [];
  const cycle = (bad, now) => { const step = decideNext(state, {bad, now, throttleMs: THROTTLE}); actions.push(step.action); state = step.state; };
  cycle(true, 1000); cycle(true, 2000);      // down
  cycle(false, 3000);                        // up -> recovery
  cycle(true, 4000); cycle(true, 5000);      // down again inside the throttle window
  cycle(false, 6000);                        // up
  assert.deepEqual(actions, ['none', 'alert', 'recover', 'none', 'none', 'none'], 'the second episode is inside the throttle, so it stays quiet');
});

test('the throttle expires and the next genuine episode is announced', () => {
  let state = {fails: 2, alerting: true, lastAlertAt: 1000};
  let step = decideNext(state, {bad: false, now: 2000, throttleMs: THROTTLE});
  state = step.state;
  step = decideNext(state, {bad: true, now: THROTTLE + 5000, throttleMs: THROTTLE});
  assert.equal(step.action, 'none');
  state = step.state;
  step = decideNext(state, {bad: true, now: THROTTLE + 6000, throttleMs: THROTTLE});
  assert.equal(step.action, 'alert');
});
