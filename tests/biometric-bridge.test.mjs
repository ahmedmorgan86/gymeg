// The biometric bridge only exists inside the Android shells. In a browser the probe
// answered 404 on every visit to /clubs, /sign-in and /member, which the page walk at
// 390 and 1280 caught as a console error on public pages. Written 2026-12-17.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the member bridge probe only runs inside the members shell', () => {
  const src = read('../app/member/member-biometric-signin.tsx');
  const gate = src.indexOf('GymOSMemberAndroid');
  const probe = src.indexOf("fetch('/__gymeg/biometric/signin/state'");
  assert.ok(gate > 0, 'the shell is detected');
  assert.ok(probe > gate, 'the probe comes after the detection, so a browser never asks');
});

test('the staff bridge probe only runs inside the manager or support shell', () => {
  const src = read('../app/staff-biometric-signin.tsx');
  const gate = src.indexOf('GymOSManagerAndroid');
  const probe = src.indexOf("fetch('/__gymeg/biometric/signin/state'");
  assert.ok(gate > 0, 'the shell is detected');
  assert.ok(probe > gate, 'the probe comes after the detection');
  assert.match(src, /GymOSSupportAndroid/, 'the support shell is covered too');
});
