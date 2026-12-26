// The renewal row in «المتابعة والدعم» keeps its two gaps by rule, not by luck.
//
// Measured on the live site 26 December 2026 (1112x800, tenant 3b073e37):
//   the member name's inline-end edge and the «ملف العضو» button's inline-start edge were both at
//   718.4 - a 0.0px gap (fixed by margin-inline-start on the button, live since 55ce4e3b), and
//   the date line's top equalled the button's bottom at 835.75 - another 0.0px gap, because the only
//   rule that set a top margin on that <p> was `.team-page .preference-row p`, which does not reach
//   the engagement page. These assertions keep both gaps and keep them scoped to this row.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');

test('the profile button keeps 8px from the name', () => {
  assert.match(css,/\.preference-row>div>\.text-button\{margin-inline-start:8px\}/,'inline-start, so the gap lands on the leading edge in Arabic and English alike');
});

test('the date line keeps 6px below the button', () => {
  assert.match(css,/article\.preference-row>div>p\{margin-block-start:6px\}/,'the date is a sibling block of the button inside the row\'s first cell');
});

test('neither rule leaks into the rest of the card', () => {
  // Both selectors name the row and the cell, so the WhatsApp button and the confirm button on the
  // same row - and every other row on the page - keep their own spacing.
  assert.doesNotMatch(css,/\.preference-row p\{margin-block-start:6px\}/,'not scoped to the row alone');
  assert.doesNotMatch(css,/(^|\})p\{margin-block-start:6px\}/,'and never to every paragraph');
});

test('the older team-page rule is untouched, so the team table keeps its own 6px', () => {
  assert.match(css,/\.team-page \.preference-row p\{color:var\(--muted\);margin-top:6px\}/,'the rule that already existed stays where it was');
});
