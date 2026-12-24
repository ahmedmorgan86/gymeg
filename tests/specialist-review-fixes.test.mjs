import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');

test('login hero cascade: column, static shot, hidden on small, support has no shots', () => {
  const css = read('app/sign-in/login.module.css');
  assert.match(css, /\.hero\{flex-direction:column/);
  assert.match(css, /\.heroShots \.heroShot\{position:static;z-index:auto/);
  assert.match(css, /@media\(max-width:899px\)\{\.heroShots\{display:none\}\}/);
  assert.match(read('app/sign-in/login.tsx'), /\{allowRegistration&&<div className=\{styles\.heroShots\}>/);
});

test('announcement time chips readable with 24px remove target', () => {
  const s = read('app/announcements.tsx');
  assert.match(s, /color: 'var\(--text\)'/);
  assert.match(s, /minWidth: '24px', minHeight: '24px'/);
});

test('member term card readable in light mode', () => {
  const css = read('app/member/member-design.css');
  assert.match(css, /data-color-mode="light"\] \.member-term-card/);
  assert.match(css, /\.member-term-card \.gx-ring-centre[^{]*\{color:var\(--text\)\}/);
});

test('Arabic is never letter-spaced', () => {
  assert.match(read('app/gymeg-design.css'), /\[dir="rtl"\] \*\{letter-spacing:0!important\}/);
});

test('footer restores WhatsApp and Facebook with mobile clearance', () => {
  const s = read('app/public-chrome.tsx');
  assert.match(s, /wa\.me\/\$\{WHATSAPP_NUMBER\}/);
  assert.match(s, /facebook\.com\/1456163137578933/);
  assert.match(read('app/public-chrome.module.css'), /\.footerBar\{padding-bottom:104px\}/);
});

test('copy qualifies WhatsApp automation and drops ambiguous marquee claims', () => {
  const s = read('app/public-site.tsx');
  assert.match(s, /واتساب التلقائي في ⁦Standard \+ Pro⁩/);
  assert.doesNotMatch(s, /'24\/7'/);
  assert.doesNotMatch(s, /\[t\('عضويات','Memberships'\),'500 '/);
  assert.match(read('app/public-chrome.tsx'), /واتساب تلقائي في ⁦Standard \+ Pro⁩/);
});

test('aeo selectors are scoped to the page class', () => {
  const css = read('app/aeo-page.module.css');
  assert.match(css, /\.page,\.page section\{border-top/);
  assert.doesNotMatch(css, /^h1\{/m);
  assert.doesNotMatch(css, /^article,section\{/m);
});
