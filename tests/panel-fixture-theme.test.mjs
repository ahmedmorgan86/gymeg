import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 22 December 2026, gate / screens on #1061:
//   /panel-fixture?view=console|390|ar: light and dark painted the same background
//   (rgb(18, 16, 28)) - the theme never applied
// The fixture dropped its class for the light theme and let `var(--bg)` come from the root
// element, which the site had already set to dark. Every capture was the dark palette, so the
// four console captures could never differ and the gate could never pass.
test('the panel fixture carries its own theme instead of inheriting the root one', () => {
  const fixture = read('app/panel-fixture/fixture.tsx');
  assert.match(fixture, /className=\{'panel-fixture ' \+/, 'the fixture no longer marks itself with the panel-fixture class');
  assert.match(fixture, /data-theme=\{theme === 'pushtorq-light' \? 'light' : 'dark'\}/, 'the fixture no longer sets data-theme from its theme prop');
});

test('the theme variables answer to the fixture, and still to html', () => {
  const css = read('app/globals.css');
  for (const theme of ['light', 'dark']) {
    assert.ok(
      css.includes(`html[data-theme="${theme}"],.panel-fixture[data-theme="${theme}"]{`),
      `the ${theme} palette no longer applies to both html and the panel fixture`,
    );
  }
});
