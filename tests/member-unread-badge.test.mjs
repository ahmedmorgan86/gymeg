import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');

test('the messages badge counts unread staff messages, not the whole thread', () => {
  assert.doesNotMatch(
    app,
    /const staffMsgs=x==='messages'\?\(data\.messages\?\?\[\]\)\.filter\(m=>m\.side==='staff'\)\.length:0/,
    'the old whole-thread count must be gone'
  );
  assert.match(app, /m\.side==='staff'&&\(!seenAt\|\|m\.at>seenAt\)/, 'only messages newer than the last read count');
  assert.match(app, /tab==='messages'\?0:/, 'nothing shows while the member is on the thread');
});

test('reading the thread is remembered per member on this device', () => {
  assert.match(app, /'gymos\.member-thread-seen\.v1\.'\+data\.member\.phone/, 'key is scoped to the member');
  assert.match(app, /if\(!stored&&latest\)localStorage\.setItem\(mk,latest\);/, 'first run seeds to the newest message instead of lighting up');
  assert.match(app, /setSeenAt\(localStorage\.getItem\(mk\)\?\?latest\)/, 'the stored mark is what the badge reads');
});

test('opening the thread clears it, and a message arriving while it is open does too', () => {
  assert.match(app, /if\(section==='messages'&&data\)\{[\s\S]{0,140}markThreadSeen\(latest\)/, 'opening the tab marks it read');
  assert.match(app, /if\(tabRef\.current==='messages'&&latest\)localStorage\.setItem\(mk,latest\);/, 'a new arrival while open is marked read');
});

test('no setState runs synchronously inside an effect for the unread mark', () => {
  assert.doesNotMatch(app, /useEffect\(\(\)=>\{[^}]{0,200}setSeenAt\(/, 'the mark is updated from handlers and loads, never from an effect body');
});

test('the member top bar opens the account menu, and the menu is where sign out lives', () => {
  assert.match(app, /<AccountMenu[\s\S]{0,400}?onSignOut=\{\(\)=>void signOut\(\)\}/, 'the top bar mounts the account menu with the sign-out handler');
  assert.match(app, /onChangePin=\{\(\)=>setShowPinForm\(true\)\}/, 'the menu carries the PIN change');
  assert.doesNotMatch(app, /member-signout-label/, 'no separate sign-out button beside the menu');
});
