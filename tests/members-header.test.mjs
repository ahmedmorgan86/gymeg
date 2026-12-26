// The members header: the scope line belongs under the title and the device state is a pill on the
// title's line, not two more cells of the five-card grid.
//
// Measured on gymeg.com 26 December at 1112, before this change: the grid was six 131.66px columns,
// the scope line sat in the sixth at 132x93 (four lines) and the device button spanned a whole
// 830x56 row with about fifty characters in it. The title's own row had 542px of free space. These
// assertions read the source, so putting either one back inside the grid fails without a browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const tsx = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/member-console.module.css', import.meta.url), 'utf8');

test('the five cards are five columns, not six with a cell for the scope line', () => {
  assert.match(css, /\.metrics\{display:grid;grid-template-columns:repeat\(5,minmax\(0,1fr\)\);gap:8px\}/, 'five cards in five equal columns');
  assert.doesNotMatch(css, /\.metrics>\*:last-child\{grid-column:1\/-1\}/, 'the last-child span existed for the device button that is no longer in the grid');
});

test('the scope line is not a child of the card grid', () => {
  const grid = tsx.slice(tsx.indexOf('className={styles.metrics}'));
  const scope = grid.indexOf('styles.scope');
  assert.ok(scope === -1, 'the scope line is drawn before the grid opens, so it cannot take a column of it');
  assert.match(tsx, /<p className=\{styles\.scope\}>\{scopeLabel\(/, 'the scope line is still rendered, directly under the header');
});

test('the device state is a pill on the title line', () => {
  const header = tsx.slice(tsx.indexOf('<header className={styles.head}>'), tsx.indexOf('</header>'));
  assert.match(header, /styles\.devicePill/, 'the pill sits in the header, where the measured free space is');
  assert.match(header, /deviceStatus/, 'and it still says the device state');
  assert.match(css, /\.devicePill\{[^}]*border-radius:999px/, 'a pill, not a full-width bar');
  const base = css.slice(css.indexOf('.devicePill{'), css.indexOf('}', css.indexOf('.devicePill{')) + 1);
  assert.doesNotMatch(base, /width:100%/, 'never full width on a desktop line');
});

test('the scope line keeps its conditional demo wording', () => {
  assert.match(tsx, /scopeLabel\(ar,\{demo:p\.state\.members\.some\(m=>m\.demo\)/, 'demo is named only when the club has demo members');
});
