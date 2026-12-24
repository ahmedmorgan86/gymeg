// 23 December 2026: /sign-in and /support-login still rendered the old ownership-footer while the
// ten public pages, /clubs and /support-install carried the unified public-chrome footer. Both
// pages render the same component (app/sign-in/login.tsx), so one footer serves both.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const login = read('../app/sign-in/login.tsx');
const css = ((read('../app/globals.css') + read('../app/app-globals.css')).replace(/@media \(/g,'@media('));
const support = read('../app/support-login/page.tsx');

test('the sign-in screen renders the compact public footer, not the ownership footer', () => {
  // 23 December 2026: the full footer put 480px under a card that used to fit one screen, and the
  // page scrolled - 1194-1337px on a 1280x800 desktop, 1578-1681px on a 390x844 phone. A sign-in
  // page does not scroll, so it takes the bar alone; the marketing pages keep the full footer.
  assert.match(login, /<PublicFooter en=\{!ar\} compact \/>/, 'the compact footer is rendered');
  const chrome = read('../app/public-chrome.tsx');
  assert.match(chrome, /export function PublicFooter\(\{en, compact = false\}/, 'the footer has a compact variant');
  assert.match(chrome, /if \(compact\) \{/, 'compact renders the bar and stops');
  for (const page of ['../app/pricing/pricing-site.tsx', '../app/features/features-site.tsx', '../app/public-site.tsx']) {
    assert.match(read(page), /<PublicFooter en=\{en\}\/>/, page + ' keeps the full footer');
  }
  assert.ok(!/ownership-footer/.test(login), 'the old footer class is gone from the component');
  assert.match(login, /import \{PublicFooter\} from '\.\.\/public-chrome';/, 'it is the shared component');
});

test('both pages get it, because /support-login renders the same component', () => {
  assert.match(support, /import Login from '\.\.\/sign-in\/login'/, '/support-login renders the sign-in component');
  assert.ok(!/ownership-footer/.test(support), '/support-login carries no footer of its own');
});

test('the auth shell keeps its two-row layout with the new footer', () => {
  assert.match(css, /\.auth-shell:has\(\.auth-footer\)\{grid-template-rows:1fr auto\}/, 'the card keeps its row and the footer follows it');
});
