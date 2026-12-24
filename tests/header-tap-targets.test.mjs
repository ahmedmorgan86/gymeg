// 23 December 2026: the header controls were measured at 390 on the served build 3bb8ca3b.
// The public header's language link was 38x44 and its logo link 143x42; the member app's two
// display controls were 58x32 and 83x32; the member avatar rule said 44 in its comment and set
// 32 in its body. Every one of them is a thumb target, so every one of them is 44px, and no
// header changes height: the panel bar stays 48px, the member bar stays 48px, and the public
// header keeps its 69px.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const block = (css, selector) => {
  const i = css.indexOf(selector + ' {');
  assert.ok(i > -1, `${selector} is in the stylesheet`);
  return css.slice(i, css.indexOf('}', i));
};

test('public header: the language link and the logo link are 44px', () => {
  const css = read('app/public-header.module.css');
  assert.match(block(css, '.lang'), /min-width:\s*44px/, 'the two-letter language link is 44 wide');
  assert.match(block(css, '.lang'), /min-height:\s*44px/, 'and 44 tall');
  assert.match(block(css, '.brand'), /min-height:\s*44px/, 'the logo link home is 44 tall');
});

test('member app: the display controls and the avatar are 44px', () => {
  const css = read('app/member/member-design.css');
  // The top-bar block pins every child; these two lines are the ones that decide the sizes.
  assert.match(css, /\.member-mobile-app \.member-topbar \.member-theme-switch\{height:44px;min-height:44px;max-height:44px;min-width:44px/,
    'the theme switch is 44x44');
  assert.match(css, /\.member-mobile-app \.member-topbar \.button\{height:44px;min-height:44px;max-height:44px;min-width:44px/,
    'and so is the language switch beside it');
  assert.match(css, /\.member-mobile-app \.member-topbar \.user-avatar,[^{]*\{width:44px;height:44px;min-width:44px;min-height:44px;max-width:44px;max-height:44px\}/,
    'the only way into settings and sign out is 44x44');
  assert.doesNotMatch(css, /\.member-theme-switch\{height:32px/, 'the 32px pin is gone');
});

test('panel: the header icons keep a 44px hit area under the design rules', () => {
  const css = ((read('app/globals.css') + read('app/app-globals.css')).replace(/@media \(/g,'@media('));
  assert.match(css, /\.icon-button\{min-width:44px;min-height:44px\}/, 'the phone rule is present');
  assert.match(css, /\.topbar \.user-avatar\{min-width:44px;min-height:44px\}/, 'the avatar too');
  assert.match(css, /\.topbar \.language-button\{min-width:44px;min-height:44px\}/, 'and the language button');
});

test('no header changed height', () => {
  const globals = ((read('app/globals.css') + read('app/app-globals.css')).replace(/@media \(/g,'@media('));
  assert.match(globals, /\.topbar\{height:48px;padding:0 16px;gap:10px\}/, 'the panel bar is still 48px');
  const member = read('app/member/member-design.css');
  assert.match(member, /height:calc\(48px \+ env\(safe-area-inset-top\)\)/, 'the member bar is still 48px');
});
