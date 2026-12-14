import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');

test('the badge counts the staff messages the server says are unread, not the whole thread', () => {
  assert.doesNotMatch(
    app,
    /const staffMsgs=x==='messages'\?\(data\.messages\?\?\[\]\)\.filter\(m=>m\.side==='staff'\)\.length:0/,
    'the old whole-thread count must be gone'
  );
  assert.match(app, /unreadStaffCount\(\(data\.messages\?\?\[\]\)/, 'the count comes from the shared rule');
  assert.match(app, /tab==='messages'\?0:/, 'nothing shows while the member is on the thread');
});

test('the read position is the member\'s, and the device copy only covers a write in flight', () => {
  assert.match(app, /'gymos\.member-thread-seen\.v1\.'\+d\.member\.phone/, 'the device key is scoped to the member');
  assert.match(app, /effectiveSeenAt\(String\(d\.seenAt\?\?''\),stored\)/, 'the marker is the later of the server position and the device copy');
  assert.match(app, /fetch\('\/api\/member-messages-seen'/, 'reading the thread is reported to the server');
  assert.doesNotMatch(app, /if\(!stored&&latest\)localStorage\.setItem\(mk,latest\);/, 'a first load no longer stamps everything as seen');
});

test('opening the thread marks it read, and a message arriving while it is open does too', () => {
  assert.match(app, /if\(section==='messages'&&data\)markThreadSeen\(latestStaffAt\(/, 'opening the tab marks it read');
  assert.match(app, /if\(tabRef\.current==='messages'\)\{[\s\S]{0,200}markThreadSeen\(latest\)/, 'a new arrival while open is marked read');
});

test('no setState runs synchronously inside an effect for the unread mark', () => {
  assert.doesNotMatch(app, /useEffect\(\(\)=>\{[^}]{0,200}setSeenAt\(/, 'the mark is updated from handlers and loads, never from an effect body');
});

test('the member top bar opens the account menu, and the menu is where sign out lives', () => {
  assert.match(app, /<AccountMenu[\s\S]{0,400}?onSignOut=\{\(\)=>void signOut\(\)\}/, 'the top bar mounts the account menu with the sign-out handler');
  assert.match(app, /onChangePin=\{trigger=>\{accountTrigger\.current=trigger;setShowPinForm\(true\);\}\}/, 'the menu carries the PIN change, and hands over its trigger so the dialog can give focus back');
  assert.doesNotMatch(app, /member-signout-label/, 'no separate sign-out button beside the menu');
});
