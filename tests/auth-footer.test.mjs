// 23 December 2026: /sign-in and /support-login still rendered the old ownership-footer while the
// ten public pages, /clubs and /support-install carried the unified public-chrome footer. Both
// pages render the same component (app/sign-in/login.tsx), so one footer serves both.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const login = read('../app/sign-in/login.tsx');
const css = read('../app/globals.css');
const support = read('../app/support-login/page.tsx');

test('the sign-in screen renders the public footer, not the ownership footer', () => {
  assert.match(login, /<PublicFooter en=\{!ar\}\/>/, 'the unified footer is rendered');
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
