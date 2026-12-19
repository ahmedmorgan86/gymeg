// The member app used to ask the server for the whole member view every 60 seconds - about
// 5 MB an hour for one open member, for a page that almost never changes. The club's realtime
// channel already carries every saved change, so the socket is the path and the poll is only
// the fallback: five minutes, and not at all while the socket is subscribed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

test('the member app listens to its club channel instead of asking every minute', () => {
  assert.match(source, /browserRealtimeClient\(\)/, 'the member app must use the shared realtime client');
  assert.match(source, /client\.channel\('club:'\+tenant\+':workspace'\)/, 'the member app must join club:<tenant>:workspace');
  assert.match(source, /channel\.on\('broadcast',\{event:'workspace\.updated'\}/, 'a saved change must refresh the member view');
  assert.doesNotMatch(source, /\},60000\);/, 'the one-minute poll must be gone');
});

test('the poll is the fallback: five minutes, and never while the socket is subscribed', () => {
  assert.match(source, /\},300000\);/, 'the fallback poll must be five minutes');
  assert.match(source, /if\(live\|\|document\.visibilityState!=='visible'\)return;/, 'the fallback must stand down while the socket is live and while the tab is hidden');
  assert.match(source, /channel\?\.unsubscribe\(\)/, 'leaving the screen must close the channel');
});
