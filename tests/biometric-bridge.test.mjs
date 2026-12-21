// The biometric bridge only exists inside the Android shells. In a browser the probe
// answered 404 on every visit to /clubs, /sign-in and /member, which the page walk at
// 390 and 1280 caught as a console error on public pages. Written 2026-12-17.
//
// The shell names moved into app/lib/biometric-ua.ts on 18 December, so this file no longer
// looks for a marker in each page: it checks the thing that still has to hold — the probe sits
// behind the shell test, and the marker list lives in one place. Which markers count, and that a
// desktop browser is not one of them, is asserted in tests/biometric-ua.test.mjs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PAGES = ['../app/member/member-biometric-signin.tsx', '../app/staff-biometric-signin.tsx'];

for (const page of PAGES) {
  test(`${page.split('/').pop()} asks the bridge only after the shell test`, () => {
    const src = read(page);
    const gate = src.indexOf('isGymegShell(navigator.userAgent)');
    const probe = src.indexOf("fetch('/__gymeg/biometric/signin/state'");
    assert.ok(gate > 0, 'the shell is detected through the shared test');
    assert.ok(probe > gate, 'the probe comes after the detection, so a browser never asks');
  });
}

test('the marker names live in one module, not in each page', () => {
  // Comments may name the shells; code may not. A page that spells a marker in code is a page
  // that will miss the next rename.
  const code = (src) => src.split('\n').filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join('\n');
  for (const page of PAGES) {
    assert.doesNotMatch(code(read(page)), /Gym(?:OS|EG)\w*Android/, `${page} must use the shared test, not its own marker list`);
  }
});
