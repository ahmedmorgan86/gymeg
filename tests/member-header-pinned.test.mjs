import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

const topbarRule = () => {
  const rule = css.match(/\.member-mobile-app \.member-topbar\{([^}]*)\}/g) ?? [];
  const pinned = rule.filter((block) => /position:fixed/.test(block));
  assert.equal(pinned.length, 1, 'exactly one rule may pin the member header');
  return pinned[0];
};

test('the member header is pinned to the very top edge, not scrolling in the page flow', () => {
  const rule = topbarRule();
  assert.match(rule, /position:fixed/, 'a header in the page flow ends up mid-screen once the page scrolls');
  assert.match(rule, /inset-block-start:0/, 'it must sit flush with the top edge of the screen');
  assert.match(rule, /inset-inline:0/, 'it must be full-bleed to both sides, with no strip of page colour');
  assert.match(rule, /width:100%/, 'it must span the whole width');
  assert.match(rule, /background:var\(--bg\)/, 'it needs the page surface so content passes underneath it');
  assert.match(rule, /z-index:\d+/, 'it must paint above the page content it covers');
});

test('no other rule leaves the header sticky or relative in the page flow', () => {
  const blocks = css.match(/\.member-mobile-app \.member-topbar\{[^}]*\}/g) ?? [];
  for (const block of blocks) {
    assert.ok(!/position:sticky/.test(block), 'a sticky header still leaves gaps at the edges and the top');
  }
});

test('page content starts below the pinned header and then scrolls underneath it', () => {
  const rule = css.match(/\.member-mobile-app \.member-app-scroll\{[^}]*padding-top[^}]*\}/g) ?? [];
  assert.equal(rule.length, 1, 'the scroll area needs one top padding sized to the header');
  assert.match(rule[0], /padding-top:calc\(72px \+ env\(safe-area-inset-top\)\)/, 'clearance must match the pinned header height');
});

test('the header sits outside the scrolling area, so nothing can scroll above it', () => {
  const header = app.indexOf('<header className="member-topbar">');
  const scroll = app.indexOf('className="member-app-scroll"');
  assert.ok(header >= 0 && scroll >= 0, 'both the header and the scroll area must exist');
  assert.ok(header < scroll, 'the header must come before the scroll area, not inside it');
});
