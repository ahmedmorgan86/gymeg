import assert from 'node:assert/strict';
import test from 'node:test';
import {alertStateOf, alertText} from '../app/lib/uptime-alert-state.ts';

test('an empty or unknown state is refused before it can reach the alert path', () => {
  for (const body of [{}, {state: ''}, {state: 'downn'}, {state: null}, null, undefined, 'down', 42]) {
    assert.ok('error' in alertStateOf(body), `expected a refusal for ${JSON.stringify(body)}`);
  }
});

test('the three states the caller can mean are accepted', () => {
  assert.deepEqual(alertStateOf({state: 'down'}), {state: 'down'});
  assert.deepEqual(alertStateOf({state: 'slow'}), {state: 'slow'});
  assert.deepEqual(alertStateOf({state: 'test'}), {state: 'test'});
});

test('each state sends its own words, and only a real down says the site is not responding', () => {
  assert.match(alertText('down', undefined), /not responding/);
  assert.match(alertText('slow', 7.25), /slow right now \(7\.3s\)/);
  assert.match(alertText('test', undefined), /test message, not an outage/);
  assert.doesNotMatch(alertText('test', undefined), /not responding/);
});
