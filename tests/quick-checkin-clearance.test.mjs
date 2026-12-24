import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));
// The button sits 80px above the bottom edge and is 51px tall, so it owns everything from 80 to
// 131px up. Two screens showed it over a control: the members search field and, on the board, the
// cash-desk card. Both render inside .workspace, so one band covers both — and it must be bigger
// than the button's own reach, or scrolling cannot lift anything clear of it.
const BUTTON_TOP = 80 + 51;

test('the band below the content clears the floating button on every phone screen', () => {
  const band = css.match(/@media \(max-width:430px\)\{\s*\.workspace\{padding-bottom:calc\((\d+)px/);
  assert.ok(band, 'the phone page keeps a band below its content');
  assert.ok(Number(band[1]) > BUTTON_TOP, `the band (${band?.[1]}px) is bigger than the button's reach (${BUTTON_TOP}px)`);
  // The selector is the shell both screens render in, not one page's own class: the members field
  // and the board's cash-desk card are both inside it.
  assert.match(css, /@media \(max-width:430px\)\{\s*\.workspace\{/, 'the band belongs to the shell, so the board and the members screen both get it');
});

test('the members screen carries no floating button, because its field is above the fold', () => {
  assert.match(css, /\.app-shell\[data-page="memberConsole"\] \.quick-checkin\{display:none\}/, 'the members screen drops the pill');
  const block = css.slice(css.indexOf('@media (max-width:430px)'));
  assert.ok(block.indexOf('.app-shell[data-page="memberConsole"]') > 0 && block.indexOf('.app-shell[data-page="memberConsole"]') < block.indexOf('/* 24 December 2026, on a 390 phone') + 2000, 'the rule sits in the phone block');
  const ws = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  assert.match(ws, /data-page=\{page\}/, 'and the shell says which page it is, or the rule never matches');
});

test('the button steps aside while a field has focus', () => {
  for (const field of ['input', 'textarea', 'select']) {
    assert.match(css, new RegExp(`\\.app-shell:has\\(${field}:focus\\) \\.quick-checkin[^{]*\\{opacity:0;pointer-events:none`), `${field} focus hides the button`);
  }
});
