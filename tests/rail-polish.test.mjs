import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workspace = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

test('ctrl+B toggles the rail next to the existing ctrl+K search', () => {
  assert.match(workspace, /e\.key\.toLowerCase\(\)==="b"[\s\S]{0,80}setRail\(r=>!r\)/, 'ctrl+B must toggle the rail');
});

test('the collapsed rail is remembered between visits', () => {
  assert.match(workspace, /localStorage\.getItem\("gymos\.rail"\)==="1"/, 'read the stored state on first render');
  assert.match(workspace, /localStorage\.setItem\("gymos\.rail",rail\?"1":"0"\)/, 'write the state when it changes');
});

test('a collapsed rail keeps a visible name for every icon', () => {
  // The rail shows group buttons, so the name has to come from two places: the button itself
  // for assistive tech, and the flyout that opens on hover for the eye.
  assert.match(workspace, /className=\{"rail-group-btn"\+[\s\S]{0,160}aria-label=\{group\.title\}/, 'each rail group button carries its name');
  assert.match(workspace, /className=\{"rail-flyout "[\s\S]{0,600}<span>\{ar\?n\.ar:n\.en\}<\/span>/, 'the flyout names every item it lists');
  assert.match(css, /\.rail-flyout\{position:fixed/, 'the flyout escapes the scrolling rail');
  assert.match(css, /\.rail-flyout\{[^}]*max-height:min\(70vh,520px\)[^}]*overflow-y:auto/, 'the flyout cannot run past the bottom of the viewport');
  assert.doesNotMatch(workspace, /rail-tip/, 'the superseded tooltip is gone rather than left dead');
});

test('the rail class never shrinks the phone drawer', () => {
  // The rail is a wide-viewport arrangement: a tablet has room for it (641 to 1000), a phone does
  // not, so the class is gated on not being a phone (2026-12-17: a tablet was falling back to the
  // hamburger at 834 while there was room for the rail).
  // 24 December: the automatic rail between 641 and 1250 went away (the shell patch: a fixed 220px
  // sidebar from 641 up), so there is no tabletRail flag to name any more. The intent is unchanged
  // and is what this asserts: the class still hangs on !narrow, so a phone never gets the rail.
  assert.match(workspace, /ASSISTANT_ON&&rail&&!narrow\?" rail":""/, 'rail class is gated on a wide viewport');
  assert.doesNotMatch(workspace, /tabletRail/, 'the automatic tablet rail is gone, not left half-wired');
  assert.match(workspace, /matchMedia\("\(max-width:640px\)"\)/, 'the phone breakpoint is the drawer breakpoint');
  assert.doesNotMatch(workspace, /\(min-width:641px\) and \(max-width:1250px\)/, 'the 641-1250 range is no longer watched: nothing collapses there any more');
});

test('the phone drawer closes with Escape and with its own button', () => {
  assert.match(workspace, /e\.key==="Escape"\)\{setMobile\(false\);\}/, 'Escape closes the drawer');
  assert.match(workspace, /className="sidebar-close"[\s\S]{0,120}setMobile\(false\)/, 'a visible close button closes it');
  assert.match(css, /\.sidebar-close\{display:none\}/, 'hidden on desktop');
  assert.match(css, /@media\(max-width:1000px\)\{\.sidebar-close\{display:inline-flex/, 'shown on phones');
});
