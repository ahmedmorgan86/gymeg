import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main = readFileSync(new URL('../mobile-android/members/src/com/pushtorq/members/MainActivity.java', import.meta.url), 'utf8');
const bridge = readFileSync(new URL('../mobile-android/members/src/com/pushtorq/members/BiometricBridge.java', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

test('the gate no longer wipes the enrolment from a cold-start cookie read', () => {
  const gate = main.slice(main.indexOf('private void startGate()'), main.indexOf('private void showGateFallback()'));
  assert.doesNotMatch(gate, /if\(!hasMemberCookie\(\)\)/, 'no cookie test before a page has loaded');
  assert.match(gate, /if\(!enabled\)\{loadHome\(\);return;\}/, 'an unenrolled device loads straight through');
  // The prompt is reached through GateBridge on purpose: a class-load failure in the gate must
  // land on the phone-and-PIN fallback instead of taking the launch down.
  assert.match(gate, /GateBridge\.unlock\(/, 'an enrolled device is prompted before the member page');
  assert.doesNotMatch(gate, /BiometricGate\.prompt\(/, 'the launch path never names the gate directly');
});

test('the enrolment is cleared only after a loaded page shows no session', () => {
  assert.match(main, /onPageFinished[\s\S]{0,260}url\.startsWith\(HOME\)&&!hasMemberCookie\(\)[\s\S]{0,200}putBoolean\(BiometricGate\.ENABLED,false\)/, 'clear on a real page load with no cookie');
});

test('the app can read and clear the flag through its own bridge paths', () => {
  assert.match(main, /BiometricBridge\.intercept\(MainActivity\.this,u,MainActivity\.this\)/, 'the bridge is consulted for requests, with the activity as its flow host');
  assert.match(bridge, /PATH="__gymeg\/biometric"/, 'fixed path');
  assert.match(bridge, /if\(rest\.equals\("\/off"\)\)\{[\s\S]{0,200}putBoolean\(BiometricGate\.ENABLED,false\)/, 'the off path clears the flag');
  assert.match(bridge, /if\(rest\.equals\("\/off"\)\)\{[\s\S]{0,80}flow\.revokeBiometric\(\)/, 'the off path revokes the server-side token');
  assert.match(bridge, /application\/json/, 'answers JSON');
});

test('the member profile shows the switch and hides it in a browser', () => {
  assert.match(app, /function BiometricRow\(/, 'row component exists');
  assert.match(app, /fetch\('\/__gymeg\/biometric'/, 'reads the state from the bridge');
  assert.match(app, /fetch\('\/__gymeg\/biometric\/off'/, 'turns it off through the bridge');
  assert.match(app, /state===null\|\|state==='unsupported'\)return null/, 'no row outside the app');
  assert.match(app, /<BiometricRow ar=\{ar\} enabled=\{!preview\}\/>/, 'mounted on the profile tab, and never in preview');
  assert.match(app, /if\(!enabled\)return;/, 'no bridge call in preview');
});
