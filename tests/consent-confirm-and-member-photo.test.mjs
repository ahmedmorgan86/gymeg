// 23 December 2026: after a PIN login the member app asked /api/account/avatar and got 403.
// The route is the club ACCOUNT's photo and answers 403 when there is no Supabase user; a member
// PIN session is not one, and the member app already has the member's own photo.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const menu = read('../app/account-menu.tsx');
const memberApp = read('../app/member/member-app.tsx');

test('the member app never asks the club-account endpoint for a photo it already has', () => {
  assert.match(memberApp, /photoFromAccount=\{false\}/, 'the member app opts out of the account photo fetch');
  assert.match(menu, /if\(!photoFromAccount\)return;/, 'the menu skips the fetch when it is told not to ask');
  assert.match(menu, /photoFromAccount=true/, 'the console and the commercial shells keep the fetch');
  assert.match(menu, /const shown=photoFromAccount&&photoNeedsFetch\(photo\)/, 'the shown photo falls back to the one passed in');
});
