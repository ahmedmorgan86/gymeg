// The members table, the sidebar and the row menu are one component family: a scrolling box that
// clips what is drawn inside it. These assertions read the stylesheets that ship, so a later patch
// that puts the pin, the sticky header or the absolute menu back fails here without a browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const globals = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const moduleCss = readFileSync(new URL('../app/member-console.module.css', import.meta.url), 'utf8');
const consoleTsx = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');

const rules = (css) => (css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+\{[^{}]*\}/g) ?? []).map((rule) => rule.trim());

test('the rule that releases the pinned column does not touch the header', () => {
  const release = rules(globals).filter((r) => /:not\(\.remaining\)/.test(r) && /#console-members-table/.test(r) && /position:\s*static/.test(r));
  assert.ok(release.length, 'the release rule is still declared');
  const headerHalf = release.filter((r) => {
    const selector = r.slice(0, r.indexOf('{'));
    return /\bth\b/.test(selector);
  });
  assert.deepEqual(headerHalf, [], 'a header cell released this way loses its sticky top and the row cells show through the header strip (measured live at 1112: elementFromPoint returned the row BUTTON at the header band)');
});

test('the released body cell takes its row background instead of a surface of its own', () => {
  const rule = rules(globals).find((r) => /^#console-members-table \.table-scroll td:last-child:not\(\.remaining\)\{/.test(r));
  assert.ok(rule, 'the rule that releases the pinned body cell is still declared');
  assert.match(rule, /background:inherit/, 'a fixed --surface reads as a lighter block on a tinted row');
  assert.match(rule, /position:static/);
});

test('every header cell of the members table sticks at the same z-index as the rest', () => {
  const rule = rules(globals).find((r) => /#console-members-table \.table-scroll thead th\.remaining/.test(r));
  assert.ok(rule, 'the money column header needs its own rule: an older build shipped one that turned it static');
  assert.match(rule, /position:sticky/);
  assert.match(rule, /top:0/);
  assert.match(rule, /z-index:7/);
});

test('the row menu is drawn outside the scrolling table, not positioned inside it', () => {
  assert.match(moduleCss, /\.rowMenuList\{position:fixed;/, 'an absolutely positioned list inside .table-scroll is cut at the box edge');
  assert.doesNotMatch(moduleCss, /\.rowMenuList\{position:absolute/);
  assert.match(consoleTsx, /<RowMenu /, 'the members table renders its row actions through the portal menu');
  assert.doesNotMatch(consoleTsx, /<details className=\{styles\.rowMenu\}/);
});

test('the pager keeps a gap from the table box so it does not sit on the last row', () => {
  assert.match(moduleCss, /\.pager\{gap:8px;margin-top:8px\}/, 'measured 0px between the box edge and the pager on live');
});

test('the sidebar card stays in the flow and steps aside on a short screen', () => {
  const bottom = rules(globals).filter((r) => /^\.sidebar-bottom\{/.test(r));
  assert.ok(bottom.length, '.sidebar-bottom is still declared');
  const positioned = bottom.filter((r) => /position:\s*sticky|position:\s*absolute|position:\s*fixed/.test(r));
  assert.deepEqual(positioned, [], 'a sticky card covers the section links it is drawn under');
  assert.match(globals, /@media\(max-height:820px\)\{\.sidebar-bottom \.cloud-card\{display:none\}\}/);
});

test('the brand label and the copyright line do not break into a third line', () => {
  // 26 December 2026: the tagline moved out of the word column into its own row across the brand,
  // because «GYM MANAGEMENT» is 130px at the kit's smallest size and the column beside the icon has 98.
  const brand = rules(globals).filter((r) => /\.brand-tag\{/.test(r)).pop();
  // 26 December 2026 (parent's decision): the tag may wrap rather than clip at the large reading
  // setting, so the guarantee is "wraps, never clipped" - normal wrapping, no overflow hidden, no ellipsis.
  assert.match(brand, /white-space:normal/, 'the tag may wrap instead of being clipped');
  assert.doesNotMatch(brand, /text-overflow:ellipsis|overflow:hidden/, 'never clipped');
  assert.match(brand, /font-size:var\(--text-13\)/, 'never below MIN_TEXT_PX = 13');
  const copy = rules(globals).find((r) => /^\.sidebar-copyright\{/.test(r));
  assert.match(copy, /overflow-wrap:normal/, 'anywhere split «محفوظة» onto a line of its own');
  assert.match(copy, /text-wrap:balance/);
});
