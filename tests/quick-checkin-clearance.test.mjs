import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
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

test('the members screen carries no floating button, because its field and its actions are above the fold', () => {
  // 24 December 2026: the rule used to sit in the 430 block, which left 431-640 uncovered - on a
  // 500px phone the pill covered «تصدير», «تحديث البيانات» and «فلاتر متقدمة», and a tap meant for
  // «تحديث البيانات» would have opened the check-in sheet. The whole band the pill is fixed in
  // (max-width:640) drops it on this screen now.
  const at = css.indexOf('.app-shell[data-page="memberConsole"] .quick-checkin{display:none}');
  assert.ok(at > 0, 'the members screen drops the pill');
  const band = css.lastIndexOf('@media (max-width:640px)', at);
  assert.ok(band > 0 && at - band < 4000, 'the rule sits in the band the floating button is fixed in');
  const before = css.slice(band, at);
  assert.ok(before.includes('.quick-checkin{position:fixed'), 'and that band is the one that makes the button float');
  const ws = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  assert.match(ws, /data-page=\{page\}/, 'and the shell says which page it is, or the rule never matches');
});

test('the button steps aside while a field has focus', () => {
  for (const field of ['input', 'textarea', 'select']) {
    assert.match(css, new RegExp(`\\.app-shell:has\\(${field}:focus\\) \\.quick-checkin[^{]*\\{opacity:0;pointer-events:none`), `${field} focus hides the button`);
  }
});
