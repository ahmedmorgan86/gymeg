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
  // The rail is the reader's own arrangement, not a width. Until 24 Dec it also switched itself on
  // from 641 to 1250px, which at 1112px left every section behind a hover flyout the page clipped;
  // Ahmed's review that day asked for the fixed 220px sidebar instead, so the class now follows the
  // toggle alone and the phone keeps the drawer.
  assert.match(workspace, /ASSISTANT_ON&&rail&&!narrow\?" rail":""/, 'rail class follows the toggle, not the width');
  assert.match(workspace, /matchMedia\("\(max-width:640px\)"\)/, 'the phone breakpoint is the drawer breakpoint');
  assert.doesNotMatch(workspace, /min-width:641px\) and \(max-width:1250px/, 'the width no longer collapses the sidebar by itself');
});

test('the phone drawer closes with Escape and with its own button', () => {
  assert.match(workspace, /e\.key==="Escape"\)\{setMobile\(false\);\}/, 'Escape closes the drawer');
  assert.match(workspace, /className="sidebar-close"[\s\S]{0,120}setMobile\(false\)/, 'a visible close button closes it');
  assert.match(css, /\.sidebar-close\{display:none\}/, 'hidden on desktop');
  assert.match(css, /@media\(max-width:1000px\)\{\.sidebar-close\{display:inline-flex/, 'shown on phones');
});
