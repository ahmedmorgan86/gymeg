// Two things a person can misread on the sign-in screen, both reported on 19 December 2026:
// an empty code box whose placeholder looked like six typed digits, and a tab row that grew to
// two lines in English at 360px while Arabic stayed on one. These hold the fixes in place.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the empty code box does not look like it already holds a code', () => {
  const src = read('app/sign-in/phone-login.tsx');
  assert.ok(!/placeholder="[•·*]/.test(src), 'no dotted placeholder: it reads as six typed digits');
  assert.match(src, /placeholder="123456"/, 'the example says what to type, not that something is typed');
});

test('the phone tab keeps one line in English at 360 without losing its name', () => {
  const login = read('app/sign-in/login.tsx');
  const tab = login.match(/<button[^>]*aria-label=\{t\('الدخول بالموبايل','Sign in by phone'\)\}[^>]*>[^<]*<\/button>/);
  assert.ok(tab, 'the tab carries the full phrase as its accessible name');
  assert.match(tab[0], /\{t\('الدخول بالموبايل','By phone'\)\}/, 'the visible label is the short one that fits one line');
});

test('a tab label cannot wrap onto a second line', () => {
  const css = read('app/sign-in/login.module.css');
  const rule = css.match(/\.entryTabs button\{[^}]*\}/)[0];
  assert.match(rule, /white-space:nowrap/, 'a wrapped label changes the row height');
  assert.match(rule, /min-width:0/, 'without it a flex item refuses to shrink below its text');
});
