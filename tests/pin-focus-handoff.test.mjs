// 24 December 2026: the forced PIN change moved from eighteen boxes to three fields, and the
// handoff between them was lost with the rewrite. A member types six digits at the club door, the
// caret stays put, they tap the empty space and think the screen died.
//
// The lesson from the same day, applied: a prop added in JSX needs the thing it drives to exist.
// This test reads the handoff out of the form and checks it against the field component - the ref
// the form hands over is the ref the input takes, and each field's completion focuses the next.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const form = read('app/member/member-pin-form.tsx');
const boxes = read('app/member/pin-boxes.tsx');

const fields = form.split('<PinField ').slice(1).map((chunk) => ({
  ref: (chunk.match(/focusRef=\{(\w+)\}/) ?? [])[1] ?? null,
  next: (chunk.match(/onComplete=\{\(\)=>(\w+)\.current\?\.focus\(\)\}/) ?? [])[1] ?? null,
}));

test('the form has three fields, each holding its own input', () => {
  assert.equal(fields.length, 3, 'three fields: current, new, confirm');
  assert.deepEqual(fields.map((f) => f.ref), ['currentField', 'newField', 'confirmField'], 'each field is given a ref');
  assert.match(boxes, /focusRef\?:RefObject<HTMLInputElement\|null>/, 'the field accepts one');
  assert.match(boxes, /<input id=\{id\} ref=\{focusRef\}/, 'and puts it on the input that takes the digits');
});

test('a full field hands the caret to the next one', () => {
  assert.equal(fields[0].next, 'newField', 'the current PIN hands the caret to the new PIN');
  assert.equal(fields[1].next, 'confirmField', 'and the new PIN hands it to the confirmation');
  assert.equal(fields[2].next, null, 'the last field does not move the caret; the button submits');
});

test('the field reports completion only when it holds a whole PIN', () => {
  assert.match(boxes, /if\(digits\.length===PIN_LENGTH\)onComplete\?\.\(digits\);/, 'complete fires on the sixth digit');
});
