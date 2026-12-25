// A component that is written, tested in isolation and never imported is not a feature.
// The visit-consistency strip sat in the repository for weeks in exactly that state: no
// screen rendered it and no stylesheet styled it. These tests hold the wiring, so the
// next reader can tell "built" from "on the screen". Written 2026-12-19.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {consistencyStrip} from '../app/lib/visit-consistency.ts';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the console imports the strip and renders it in both places', () => {
  const src = read('app/member-console.tsx');
  assert.match(src, /import ConsistencyStrip from '\.\/consistency-strip'/, 'the console imports it');
  const renders = src.match(/<ConsistencyStrip[\s\S]*?\/>/g) ?? [];
  assert.ok(renders.length >= 2, 'it is rendered in the list and in the member file');
  assert.ok(renders.some((tag) => /compact/.test(tag)), 'the list gets the compact form');
  assert.ok(renders.some((tag) => !/compact/.test(tag)), 'the member file gets the full form');
});

test('the strip is drawn from the last-visits answer the console already fetches', () => {
  const console_ = read('app/member-console.tsx');
  // state.visits is empty in the console slice: the row's last-visit column already comes from
  // /api/workspace/last-visits, and that answer now carries the days too. Reading state.visits
  // drew an empty strip for a member who had just checked in (19 December 2026).
  assert.match(console_, /p\.visitDays\?\.get\(id\)/, 'the strip reads the visit days from the last-visits answer');
  assert.match(console_, /p\.state\.visits\.filter\(v=>v\.member===id\)/, 'and keeps the state slice as the fallback');
  const hook = read('app/use-last-visits.ts');
  assert.match(hook, /chooseVisitDays/, 'the hook exposes the days');
  const page = read('app/lib/last-visits-page.ts');
  assert.match(page, /days:Record<string,string\[\]>/, 'the bounded read returns days');
  assert.match(page, /LIMIT 60/, 'widened from one day per member to the strip window');
  const route = read('app/api/workspace/last-visits/route.ts');
  assert.match(route, /days:Object\.fromEntries/, 'a coach scope filters the days as well as the last day');
});

test('a member with no visits reads as empty, not as a number or an error', () => {
  const strip = consistencyStrip([], '2026-12-19', 8);
  assert.equal(strip.state, 'none');
  assert.equal(strip.gapDays, null);
  assert.equal(strip.recent, 0);
  assert.equal(strip.weeks.length, 8);
  assert.ok(strip.weeks.every((filled) => filled === false), 'every bar is empty');
});

test('the strip has styles, so it renders as bars and not as a line of text', () => {
  const css = read('app/globals.css');
  assert.match(css, /\.consistency-strip-bars i\{[^}]*width:/, 'a bar has a width');
  assert.match(css, /\.consistency-strip-bars i\[data-filled="1"\]\{[^}]*background:var\(--accent/, 'a filled bar carries the shell accent');
  // The empty bar must contrast with the row it sits on: --surface-soft on a dark row is the
  // colour that made the strip present in the DOM and invisible on the screen.
  assert.ok(!/\.consistency-strip-bars i\{[^}]*background:var\(--surface-soft\)/.test(css), 'an empty bar is not the row colour');
  assert.match(css, /\.consistency-strip-bars i\{[^}]*background:color-mix/, 'an empty bar is drawn from the text colour');
  assert.match(css, /\.consistency-strip\[data-compact="1"\]/, 'the compact form is styled too');
});

test('the member consistency card does not draw an empty grid for a member with no visits', () => {
  // Measured on the live member portal, 25 December 2026: a member with zero visits got the full
  // twelve-week grid - about 84 empty squares, 301px tall at 390 - with "no attendance recorded
  // yet" printed underneath it. A new member of a new club met the empty box before the sentence.
  const src = read('app/member/member-consistency.tsx');
  assert.match(src, /if \(!days\.length\)/, 'the component returns early when there is no day to draw');
  const guard = src.slice(src.indexOf('if (!days.length)'), src.indexOf('const grid ='));
  assert.match(guard, /return \(/, 'and it returns instead of drawing the grid');
  assert.ok(!/member-consistency-grid/.test(guard), 'the empty state draws no grid');
  assert.match(guard, /لسه مفيش حضور/, 'it says so in the words the member reads');
  assert.match(src, /const grid = visitConsistency\(days, today, 12\)/, 'the grid is still drawn once there is a visit');
});
