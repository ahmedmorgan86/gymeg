import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const panel = readFileSync(new URL('../app/notification-center.tsx', import.meta.url), 'utf8');

test('a pulse notice id names the event, not the day it was raised', () => {
  const line = panel.split('\n').find((l) => l.includes("id:'pulse:'"));
  assert.ok(line, 'the pulse notice id must exist');
  assert.ok(!/p\.asOf/.test(line), 'the club day must not be part of the id');
  assert.ok(/p\.member/.test(line) && /p\.rule/.test(line) && /p\.evidence/.test(line), 'member, rule and evidence identify the event');
});

test('the panel reads and writes the read list on the server', () => {
  assert.ok(panel.includes("fetch('/api/notifications/read?branch='"), 'the panel must load the server read list');
  assert.ok(panel.includes("fetch('/api/notifications/read',{method:'POST'"), 'the panel must write reads back to the server');
});

test('opening the panel is what marks notices read, not closing it', () => {
  const effect = panel.match(/useEffect\(\(\)=>\{\s*if\(!open\)return;([\s\S]*?)\},\[open,notices\.length\]\);/);
  assert.ok(effect, 'the mark-on-open effect must exist');
  assert.ok(effect[1].includes('markSeen(ids)'), 'it must mark what is on screen when the panel opens');
  assert.ok(!/if\(open\)\{seenRef/.test(panel), 'the old mark-on-close path must be gone');
});

test('the badge is the sum of the two groups the panel draws, never a count of its own', () => {
  const lib = readFileSync(new URL('../app/lib/notification-read-state.ts', import.meta.url), 'utf8');
  assert.match(lib, /export function panelView</, 'one function must own the arithmetic');
  assert.match(lib, /total: groups\[0\]\.count \+ groups\[1\]\.count/, 'the total is the sum of the two group counts');
  assert.match(lib, /export function unreadCount\(notices: NoticeView\[\], read: string\[\]\): number \{\s*return panelView\(notices, read\)\.total;\s*\}/, 'the badge number must be that same total');
  assert.ok(panel.includes('const view=panelView(notices,read,'), 'the panel must render from the same view');
  assert.ok(panel.includes('view.groups.map(group=>'), 'the panel must draw the groups it counts');
  assert.ok(panel.includes('data-group={group.key} data-count={group.count}'), 'each group must carry its count');
  assert.ok(panel.includes('data-count={unread}'), 'the badge must carry the same total');
});

test('badge, group counts and drawn rows agree on a fixture with both kinds', () => {
  const lib = readFileSync(new URL('../app/lib/notification-read-state.ts', import.meta.url), 'utf8');
  const start = lib.indexOf('export function panelView<');
  const end = lib.indexOf('/** The badge number');
  assert.ok(start > 0 && end > start, 'panelView must be present and extractable');
  const body = lib
    .slice(start, end)
    .replace(/export function panelView[^{]*\{/, 'function panelView(notices, read, filter = \'all\') {')
    .replace(/const groups: NoticeGroup<[^>]*>\[\] = \[/, 'const groups = [');
  const panelView = new Function(`${body}; return panelView;`)();
  const notices = [
    { id: 'pulse:a:gap:1', pulse: true, isMessage: false },
    { id: 'pulse:b:renewal:2', pulse: true, isMessage: false },
    { id: 'pulse:c:expired:3', pulse: true, isMessage: false },
    { id: 'err:1', pulse: false, isMessage: false },
    { id: 'msg:1', pulse: false, isMessage: true },
    { id: 'msg:2', pulse: false, isMessage: true }
  ];
  const read = ['pulse:c:expired:3', 'msg:2'];
  const view = panelView(notices, read);
  const sum = view.groups.reduce((n, g) => n + g.count, 0);
  assert.equal(view.total, sum, 'the total is the sum of the group counts');
  assert.equal(view.total, 4, 'four of the six are unread');
  assert.deepEqual(view.groups.map((g) => g.key), ['notices', 'messages']);
  assert.equal(view.groups[0].count, 3, 'three follow-up notices are unread');
  assert.equal(view.groups[1].count, 1, 'one member message is unread');
  const drawn = panelView(notices, read, 'unread');
  assert.equal(drawn.groups.reduce((n, g) => n + g.rows.length, 0), view.total, 'the unread view draws exactly the badge number of rows');
  assert.equal(panelView(notices, read, 'messages').groups[1].rows.length, 2, 'the messages filter draws both member messages');
});
