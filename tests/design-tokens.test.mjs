
// Measuring contrast over a gradient: read background-image, not background-color. On 25 December
// 2026 a sweep of /contact reported 1.06:1 for the white text on the contact block because the
// check took the nearest solid background and ignored the linear-gradient behind the text. The real
// figure came from the gradient's stops - 4.08 at the lightest and 5.49 at the darkest - and the
// fix was to start the gradient at --pt-primary instead of --pt-electric (5.49 at the lightest
// point). A number that low on white text is a measuring mistake before it is a design fault.
// Design rules from the user's third video, 2026-12-17: no pure colours. Greys are tinted and the
// accents softened, so nothing in the CSS may name #fff, #ffffff, #000 or #000000 again. The tokens
// live in globals.css (:root --paper, --on-accent, --ink) and every file points at them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

function cssFiles(dir = 'app') {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

test('no CSS file names a pure white or pure black colour', () => {
  const offenders = [];
  for (const file of cssFiles()) {
    const source = readFileSync(file, 'utf8');
    const match = source.match(/#(?:fff|ffffff|000|000000)\b/i);
    if (match) offenders.push(file + ' -> ' + match[0]);
  }
  assert.deepEqual(offenders, [], 'use var(--paper), var(--on-accent) or var(--ink) instead');
});

test('the tinted tokens exist where every stylesheet can reach them', () => {
  const globals = readFileSync('app/globals.css', 'utf8');
  for (const token of ['--paper:', '--on-accent:', '--ink:']) {
    assert.ok(globals.includes(token), token + ' must be declared in globals.css');
  }
});
