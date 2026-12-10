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
  assert.ok(effect[1].includes('markRef.current(ids)'), 'it must mark what is on screen when the panel opens');
  assert.ok(!/if\(open\)\{seenRef/.test(panel), 'the old mark-on-close path must be gone');
});
