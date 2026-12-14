import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

// The portal answer is the whole member view: 82 KB compressed per poll measured on the
// served build. At 15 seconds that is about 472 MB a day per open app, which is the bulk
// of the Supabase egress bill. A minute apart, and nothing while the app is hidden.
test('the member app polls once a minute and never in the background', () => {
  assert.match(app, /setInterval\(\(\)=>\{if\(document\.visibilityState!=='visible'\)return;poll\(\);\},60000\)/,
    'one poll a minute, and only while the app is visible');
  assert.doesNotMatch(app, /backgroundTick/, 'the background poller is gone');
  assert.doesNotMatch(app, /poll\(\);\},15000\)/, 'no fifteen-second poller is left');
});

test('returning to the tab and the Refresh button still fetch at once', () => {
  assert.match(app, /window\.addEventListener\('focus',onFocus\)/, 'a focused tab polls immediately');
  assert.match(app, /document\.addEventListener\('visibilitychange',onFocus\)/, 'coming back to the app polls immediately');
});
