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
  assert.match(workspace, /aria-label=\{ar\?n\.ar:n\.en\} onMouseEnter=/, 'each nav button carries its name');
  assert.match(workspace, /className=\{"rail-tip "/, 'a hover tooltip element exists');
  assert.match(css, /\.rail-tip\{position:fixed/, 'the tooltip escapes the scrolling rail');
});

test('the rail class never shrinks the phone drawer', () => {
  assert.match(workspace, /ASSISTANT_ON&&rail&&!narrow\?" rail":""/, 'rail class is gated on a wide viewport');
  assert.match(workspace, /matchMedia\("\(max-width:1000px\)"\)/, 'viewport listener present');
});

test('the phone drawer closes with Escape and with its own button', () => {
  assert.match(workspace, /e\.key==="Escape"\)\{setMobile\(false\);\}/, 'Escape closes the drawer');
  assert.match(workspace, /className="sidebar-close"[\s\S]{0,120}setMobile\(false\)/, 'a visible close button closes it');
  assert.match(css, /\.sidebar-close\{display:none\}/, 'hidden on desktop');
  assert.match(css, /@media\(max-width:1000px\)\{\.sidebar-close\{display:inline-flex/, 'shown on phones');
});
