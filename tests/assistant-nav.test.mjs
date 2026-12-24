import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const panel = readFileSync(new URL('../app/assistant-panel.tsx', import.meta.url), 'utf8');
const route = readFileSync(new URL('../app/api/assistant/route.ts', import.meta.url), 'utf8');
const fallback = readFileSync(new URL('../app/lib/assistant-fallback.ts', import.meta.url), 'utf8');

test('an answer never hands the member a button for a screen the panel can open', () => {
  assert.ok(!/navButton/.test(panel), 'no destination button may be rendered');
  assert.ok(!/افتح «/.test(panel), 'no “open” button label may be rendered');
});

test('openSection navigates first and then closes the panel', () => {
  const body = panel.match(/const openSection = \(id: string, modal\?: string\) => \{([\s\S]*?)\n  \};/);
  assert.ok(body, 'openSection must exist');
  const text = body[1];
  const nav = text.indexOf('onNavigate(id, modal)');
  const close = text.indexOf('setOpen(false)');
  assert.ok(nav >= 0, 'openSection must navigate');
  assert.ok(close >= 0, 'openSection must close the panel');
  assert.ok(nav < close, 'navigate before closing so the page is already changing under the panel');
});

test('the panel takes the member to the named screen itself, after the answer is readable', () => {
  const body = panel.match(/const takeToSection = \(id: string, modal\?: string\) => \{([\s\S]*?)\n  \};/);
  assert.ok(body, 'takeToSection must exist');
  const text = body[1];
  assert.ok(/setTimeout\(/.test(text), 'the move must be scheduled, not fired before the answer is read');
  assert.ok(/openSection\(id, modal\)/.test(text), 'the scheduled move must go through openSection, carrying any form the answer asked for');
  assert.ok(/id === section/.test(text), 'a screen the member is already on needs no move');
  assert.ok(/if \(modal\) onNavigate\(id, modal\)/.test(text), 'a form the answer asked for still opens on the screen the member is already on');
});

test('an answer that carries a destination schedules the move', () => {
  assert.ok(/if \(target\) takeToSection\(target, data\.action\?\.modal\)/.test(panel), 'send() must open the destination the answer named, with the form it asked for');
});

test('the destination follows the words in the question, not only the model', () => {
  assert.ok(/const said = matchSection\(parsed\.data\.message, lang\);/.test(route), 'the screen named in the question must be matched');
  assert.ok(/if \(said\) section = said;/.test(route), 'a named screen must win over the model’s section');
});

test('no answer points at a button, and the promise strip stays in place', () => {
  assert.ok(!/الزر تحت يفتحه/.test(fallback), 'the guide answer must not point at a button');
  assert.ok(/أفتح لك/.test(fallback), 'the guide answer must say the panel opens the screen');
  assert.ok(/سأقوم\\s\+بنقلك/.test(fallback), 'the promise strip must stay in place');
});
