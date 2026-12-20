import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workspace = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
const controlRoom = readFileSync(new URL('../app/control-room.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');

test('today opens as a club control room with three big numbers', () => {
  assert.match(workspace, /gx-today/);
  assert.match(workspace, /غرفة تحكم النادي/);
  assert.match(workspace, /حضور اليوم/);
  assert.match(workspace, /تحصيل العضويات هذا الشهر/);
  assert.match(workspace, /تجديدات خلال 7 أيام/);
  assert.match(workspace, /<PulseLine\/>/);
});

test('monthly rings measure collections, attendance and renewals from existing data', () => {
  assert.match(workspace, /حلقة التحصيل/);
  assert.match(workspace, /حلقة الحضور/);
  assert.match(workspace, /حلقة التجديدات/);
  assert.match(workspace, /gxPrevCollections/);
  assert.match(workspace, /gxPrevMonthVisits/);
  assert.match(workspace, /scopeLabel\(ar,\{demo:true,archived:true/);
});

test('purple leads the shell and motion respects reduced motion', () => {
  assert.match(css, /\.app-shell \.sidebar nav button\.active\{[^}]*--gx-purple/);
  assert.match(css, /\.gx-pulse-live\{[^}]*animation:gx-pulse-move/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{[\s\S]*?\.gx-pulse-live\{animation:none/);
  assert.match(controlRoom, /prefers-reduced-motion: reduce/);
  assert.match(controlRoom, /ringFraction/);
});
