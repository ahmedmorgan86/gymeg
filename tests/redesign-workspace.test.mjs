import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workspace = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
const controlRoom = readFileSync(new URL('../app/control-room.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');

test('today opens on his six cards, with the control room figures inside them', () => {
  // 24 December 2026 (5f2f4cdf): the control room stopped being a section of its own. The six cards
  // are the console home, and what the room showed rides inside them - the month's collections and
  // the seven-day renewals in the cash card, the three gauges in the strip under the cards. The
  // decision this protects is the same one: the manager opens on the club's numbers, not on a list.
  assert.match(workspace, /<ClubBoard state=\{s\}/, 'the home is the six cards');
  assert.match(workspace, /monthlySummary=\{moneyAllowed\?<p className="small">\{t\("تحصيل الشهر"/, 'collections ride in the cards');
  assert.match(workspace, /تجديدات خلال 7 أيام/, 'and the seven-day renewals beside them');
  assert.match(workspace, /<div className="gx-month-strip" aria-label=\{t\("حلقات الشهر"/, 'the three gauges sit in the strip under the cards');
  for (const ring of ['حلقة التحصيل', 'حلقة الحضور', 'حلقة التجديدات']) assert.match(workspace, new RegExp(ring), `${ring} is still drawn`);
  // The pulse line this test used to require is imported in workspace.tsx and rendered nowhere -
  // 5f2f4cdf took it out with the control room. It is not asserted, and not pretended to be there.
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
