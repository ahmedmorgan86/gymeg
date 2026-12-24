// 23 December 2026, the four the audit found on db98d487.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the workspace header keeps 44px targets at every width', () => {
  const css = read('app/globals.css');
  // The 44px block sits outside any media query now, so 1280 gets it too.
  const rule = css.match(/\.topbar \.icon-button,\.topbar \.user-avatar,\.topbar \.language-button,\.topbar \.branch-select,\.topbar \.header-menu-trigger\{min-width:44px;min-height:44px\}/);
  assert.ok(rule, 'the always-on rule is present');
  const before = css.slice(0, rule.index);
  const lastMedia = before.lastIndexOf('@media');
  const opened = lastMedia > -1 && before.slice(lastMedia).split('{').length - 1 > before.slice(lastMedia).split('}').length - 1;
  assert.equal(opened, false, 'the rule is not trapped inside a media query');
});

test('every confirmation dialog announces itself', () => {
  const src = read('components/ui/alert-dialog.tsx');
  assert.match(src, /role="alertdialog"/, 'the shared content has the role');
  assert.match(src, /aria-modal="true"/, 'and says the page behind is inert');
});

test('the close-snapshot press is answered, not swallowed', () => {
  const src = read('app/reports-page.tsx');
  assert.match(src, /onClick=\{\(\)=>\{if\(!closeCashValid\)setCloseHint\(true\);\}\}/, 'the button answers a press with no valid amount');
  assert.doesNotMatch(src, /disabled=\{!closeCashValid\}/, 'it is no longer a dead disabled button');
  assert.match(src, /if\(!\/\^\\d\+\(\\\.\\d\{1,2\}\)\?\$\/\.test\(raw\)\)\{setCloseHint\(true\);return;\}/, 'the submit guard answers too');
  assert.match(src, /closeHint\|\|!closeCash/, 'the line shows before the first press as well');
});

test('the forced PIN change walks the caret from one field to the next', () => {
  // 24 December 2026: the screen is three fields now, not eighteen boxes, so the old assertions
  // (focusField, .pin-boxes) named a design that no longer exists and would have stayed red
  // forever without protecting anything. The behaviour is the same and is what is asserted: the
  // current PIN hands the caret to the new one, and the new one to the confirmation.
  const src = read('app/member/member-pin-form.tsx');
  const fields = src.split('<PinField ').slice(1);
  assert.equal(fields.length, 3, 'three fields: current, new, confirm');
  const next = (chunk) => (chunk.match(/onComplete=\{\(\)=>(\w+)\.current\?\.focus\(\)\}/) ?? [])[1];
  const ref = (chunk) => (chunk.match(/focusRef=\{(\w+)\}/) ?? [])[1];
  assert.equal(next(fields[0]), ref(fields[1]), 'the current PIN hands over to the new one');
  assert.equal(next(fields[1]), ref(fields[2]), 'and the new one to the confirmation');
  assert.equal(next(fields[2]), undefined, 'the last field submits instead of moving on');
});
