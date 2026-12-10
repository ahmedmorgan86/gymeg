import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../app/assistant-panel.tsx', import.meta.url), 'utf8');

test('every section button navigates and closes the panel in the same tap', () => {
  const handlers = source.match(/onClick=\{\(\) => openSection\(/g) ?? [];
  assert.equal(handlers.length, 2, 'both the answer button and the note button must use openSection');
  assert.ok(!/onClick=\{\(\) => onNavigate\(/.test(source), 'no button may navigate without closing the panel');
});

test('openSection navigates first and then closes the panel', () => {
  const body = source.match(/const openSection = \(id: string\) => \{([\s\S]*?)\};/);
  assert.ok(body, 'openSection must exist');
  const text = body[1];
  const nav = text.indexOf('onNavigate(id)');
  const close = text.indexOf('setOpen(false)');
  assert.ok(nav >= 0, 'openSection must navigate');
  assert.ok(close >= 0, 'openSection must close the panel');
  assert.ok(nav < close, 'navigate before closing so the page is already changing under the panel');
});

test('no answer promises to move the member; the button is the only offer', () => {
  const fallback = readFileSync(new URL('../app/lib/assistant-fallback.ts', import.meta.url), 'utf8');
  assert.ok(/سأقوم\\s\+بنقلك/.test(fallback), 'the promise strip must stay in place');
});
