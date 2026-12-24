import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Measured on the live build 3b94705c, raw HTML, 25 December:
//   /faq       -> "و Pulse بيرتّب مين قرب ينتهي…"  a space between the conjunction waw and the word
//   / , /about -> "و\u2066Pulse\u2069 يرتّب…"       the waw glued to an LRI control character
// Neither is a rendering opinion: the first is a space that should not be there, the second is an
// invisible character in the served HTML.
//
// Scoped to the word that was measured. The same pattern exists in a few other strings in
// aeo-pages.ts ("و iPhone", "GymEG و Gym Engine", "Basic و Standard و Pro"); those are listed for a
// decision rather than changed here, and this guard must not pretend to cover them.
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the FAQ answer about Pulse carries no space after the waw', () => {
  const source = read('app/lib/aeo-pages.ts');
  assert.equal(source.includes('\u0648 Pulse'), false, 'a waw, a space and Pulse');
  assert.equal(source.includes('\u0648Pulse'), true, 'the glued form is what ships');
});

test('the Pulse answer on / and /about carries no isolate', () => {
  const source = read('app/public-site.tsx');
  assert.equal(source.includes('\u0648\u2066Pulse\u2069'), false, 'a waw glued to an LRI and Pulse');
  assert.equal(source.includes('\u0648Pulse'), true, 'the glued form is what ships');
});

test('the isolates that carry plan names and prices are untouched', () => {
  assert.match(read('app/public-site.tsx'), /\u2066Standard \+ Pro\u2069/, 'the plan pair keeps its isolate');
  assert.match(read('app/features/features-site.tsx'), /\u2066Basic\u2069/, 'the plan names keep theirs');
  assert.match(read('app/public-site.tsx'), /\u0648\u2066\$\{P\.standard\.y\}\u2069/, 'a waw glued to a price keeps its isolate');
});
