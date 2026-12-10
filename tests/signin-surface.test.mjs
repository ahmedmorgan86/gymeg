import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The sign-in screen is the one page that is shown before anyone is signed in.
// It must not carry app settings, device controls or anything else that only
// makes sense for a signed-in club inside the Windows app: the Windows settings
// card (sign-in refresh, voices, local snapshot path, server) leaked there and
// was visible to a person who had not authenticated at all.
const signIn = readFileSync(new URL('../app/sign-in/login.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');

test('the sign-in page renders no app-settings or Windows-only surface', () => {
  for (const banned of ['desktop-tools', 'DesktopTools', 'device-center', 'music-room', 'announcements']) {
    assert.ok(!signIn.includes(banned), `sign-in must not use ${banned}`);
  }
});

test('the Windows settings card still lives on the signed-in workspace', () => {
  assert.match(workspace, /import DesktopTools from "\.\/desktop-tools"/);
  assert.match(workspace, /<DesktopTools/);
});
