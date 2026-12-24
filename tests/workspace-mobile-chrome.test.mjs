import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));
// The phone block this batch added, at the end of the stylesheet so it wins on order.
const phone = css.slice(css.lastIndexOf('@media (max-width: 640px) {'));
const rule = (selector) => {
  const at = phone.indexOf(selector + ' {');
  return at === -1 ? '' : phone.slice(at, phone.indexOf('}', at) + 1);
};

test('a phone drops the section name from the workspace top bar instead of truncating it', () => {
  assert.match(rule('.topbar .breadcrumb > b'), /display:\s*none/, 'the section name is hidden on phones');
  assert.doesNotMatch(rule('.topbar .breadcrumb'), /display:\s*none/, 'the bar itself stays: the menu button lives inside it');
});

test('the workspace reserves the member app room for the floating assistant', () => {
  assert.match(rule('.app-shell'), /--assistant-clearance:\s*170px/, 'the reserved space matches the member app');
  assert.match(css, /\.app-shell[^{]*\{padding-block-end:var\(--assistant-clearance\)\}/, 'the shell pads by that amount');
});

test('a section strip scrolls at full length instead of truncating its labels', () => {
  const strip = rule('.tabs, .tabs.standalone, .operations-page .tabs');
  assert.match(strip, /flex-wrap:\s*nowrap/, 'the strip stays on one line');
  assert.match(strip, /overflow-x:\s*auto/, 'and scrolls sideways');
  const item = rule('.tabs > button, .tabs.standalone > button, .operations-page .tabs > button');
  assert.match(item, /flex:\s*0 0 auto/, 'items keep their full width');
  assert.match(item, /white-space:\s*nowrap/, 'labels never wrap or clip');
});
