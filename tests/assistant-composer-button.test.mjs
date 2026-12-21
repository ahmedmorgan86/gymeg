import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The assistant's send button is a primary action and it was the only one on the panel with
// no hover, no press and a 42px box, two pixels under the 44px touch floor. Measured from the
// stylesheet on 21 December; the rest of the site's primaries read --btn-* (app/buttons.css).

const raw = readFileSync(new URL('../app/assistant-panel.module.css', import.meta.url), 'utf8');
// Comments carry prose with punctuation; strip them so a selector is never read as part of one.
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, sel]) => sel.split(',').some((part) => part.trim().replace(/\s+/g, ' ') === selector))
  .map(([, , body]) => body)
  .join(';');

test('the composer button clears the touch floor', () => {
  const base = rule('.composer button');
  assert.ok(base, 'the composer button rule exists');
  for (const prop of ['min-width', 'min-height', 'width', 'height']) {
    const value = base.match(new RegExp(`${prop}:\\s*(\\d+)px`))?.[1];
    assert.ok(Number(value) >= 44, `${prop} is ${value}px, the floor is 44px`);
  }
});

test('the composer button paints the shared fill, not a private hex', () => {
  const base = rule('.composer button');
  assert.match(base, /background:\s*var\(--pt-primary/, 'the fill is the site primary');
  assert.doesNotMatch(base, /background:\s*#/, 'no private hex on the fill');
});

test('the composer button answers a pointer and a press', () => {
  const base = rule('.composer button');
  assert.match(base, /transition:[^;]*background-color/, 'the fill change is animated');
  assert.match(rule('.composer button:hover:not(:disabled)'), /background:\s*var\(--btn-bg-hover/, 'hover is the shared hover fill');
  assert.match(rule('.composer button:active:not(:disabled)'), /transform:\s*scale\(0\.96\)/, 'the press is the shared .96');
});

test('one rule owns the box, and nothing drags it back under 44px', () => {
  const boxes = [...css.matchAll(/\.composer button \{[^}]*\}/g)].map((m) => m[0]);
  assert.equal(boxes.length, 1, 'one rule owns the composer button box');
  assert.doesNotMatch(css, /\.composer button[^{]*\{[^}]*height:\s*(?:[0-3]?\d)px/, 'nothing re-sizes it under 44px');
});


// The four follow-ups the panel carried: a press that grew instead of shrinking, a focus ring
// painted in the page colour, a 30px header button under the touch floor, and an accent that
// defaulted to #6658ee instead of the site's action colour.

test('the launcher press shrinks, like every other press on the site', () => {
  assert.doesNotMatch(css, /scale\(1\.12\)/, 'nothing grows on press');
  assert.match(rule('.launcher:active'), /scale\(0\.96\)/, 'the launcher press is the shared .96');
});

test('no focus ring is painted in the page colour', () => {
  assert.doesNotMatch(css, /\.launcher:focus-visible\s*\{[^}]*outline:[^;]*var\(--paper\)/, 'a paper ring on a paper page is no ring');
  assert.match(rule('.launcher:focus-visible'), /outline:\s*2px solid var\(--gx-purple-bright/, 'the visible ring is the one that paints');
});

test('the 30px header button still offers a 44px touch target', () => {
  const box = rule('.headButton');
  assert.match(box, /width:\s*30px/, 'the box stays 30px so the header row does not move');
  assert.match(box, /position:\s*relative/, 'the hit area needs a positioned parent');
  assert.match(rule('.headButton::after'), /inset:\s*-7px/, '30 + 7 + 7 = 44');
});

test('the launcher falls back to the site action colour, not a second purple', () => {
  assert.match(rule('.launcher'), /background:\s*var\(--accent, var\(--pt-primary\)\)/, 'a club accent still wins; the default is the brand');
  assert.doesNotMatch(css, /var\(--accent, #6658ee\)/, 'no #6658ee default left in the panel');
});
