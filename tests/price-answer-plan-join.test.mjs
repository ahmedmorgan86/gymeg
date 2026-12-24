// 24 December 2026: the price answer on the home page and on /about is built from the plan catalogue,
// and it joined the plan names with an Arabic waw: "… والبوابات في Standard وPro". The waw sits on the
// Latin name, and the Cairo face draws that pair as a single glyph that reads like a "g". The sentence
// ships twice per page - once in the visible <details> answer and once in the FAQ JSON-LD - so both
// places were wrong from one line. A source scan for a glued waw never saw it, because the source
// holds a join() call and the glue only appears once the names are rendered.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const site = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');

test('the plan names in the price answer are joined with +, not an Arabic waw', () => {
  assert.doesNotMatch(site, /\.join\(' و'\)/, 'a waw between two Latin plan names is the glyph collision');
  assert.match(site, /\.map\(plan=>plan\.name\)\.join\(' \+ '\)/, 'the names are joined with +');
});

test('the joined run is isolated, so the order holds inside the Arabic sentence', () => {
  assert.match(site, /في ⁦'\+plans\.filter\(plan=>plan\.features\.pulse\)/, 'the run opens with an isolate (the file carries the character itself, as line 120 does)');
  assert.match(site, /join\(' \+ '\)\+'⁩\.'/, 'and closes before the full stop');
});
