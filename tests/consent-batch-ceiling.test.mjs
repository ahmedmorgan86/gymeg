// 23 December 2026: the consent batch endpoint took 50 links in one call and the button asked for
// 20 - a quarter of what it was allowed, which is ten presses instead of four for a club with 200
// members. The button now uses the ceiling, and this check keeps the two numbers together.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the button asks for the endpoint\'s whole batch ceiling', () => {
  const route = read('app/api/whatsapp-consent-requests/route.ts');
  const ceiling = Number(route.match(/const BATCH_MAX = (\d+);/)[1]);
  const panel = read('app/whatsapp-panel.tsx');
  const used = Number(panel.match(/const CONSENT_BATCH_LIMIT = (\d+);/)[1]);
  assert.equal(used, ceiling, `the panel asks for ${used}, the endpoint allows ${ceiling}`);
  assert.match(panel, /limit: CONSENT_BATCH_LIMIT\}/, 'the request body uses it');
  assert.doesNotMatch(panel, /Math\.min\(20,/, 'no leftover 20 in the button or its question');
  assert.match(panel, /Math\.min\(CONSENT_BATCH_LIMIT, neverAsked\.length\)/, 'the label counts the same ceiling');
});

test('the endpoint still caps the call and the day', () => {
  const route = read('app/api/whatsapp-consent-requests/route.ts');
  assert.match(route, /const BATCH_MAX = 50;/);
  assert.match(route, /const DAILY_MAX = 300;/);
  assert.match(route, /\.max\(BATCH_MAX\)/, 'the schema enforces the ceiling rather than trusting the caller');
});
