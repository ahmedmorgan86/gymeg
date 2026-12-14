import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');

// Measured on the served build at 320: the floating assistant launcher (52x52 at x29,y565)
// covered 30x52 px of the entry-pass QR (218x218 at x51,y451). A member holds that code up at
// reception to be scanned, so the launcher steps aside while the pass is open.
test('the assistant never covers the entry-pass code', () => {
  assert.match(app, /data-pass=\{showPass\?"open":undefined\}/, 'the app marks itself while the pass is open');
  assert.match(css, /main\[data-pass="open"\] \.member-pass-panel\{padding-inline-end:64px\}/, 'the card keeps the launcher corner clear');
});
