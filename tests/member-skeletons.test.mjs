// 23 December 2026: the members table emptied to 1,432 characters for 600-1,200 ms while the list
// request was in flight, then the rows landed and the table jumped. The skeleton is tied to the
// request's own loading flag, not to a timer, and its rows match the real row's columns.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the console index reports when its request is in flight', () => {
  const src = read('app/use-console-index.ts');
  assert.match(src, /loading:boolean/, 'the hook returns a loading flag');
  assert.match(src, /setBusy\(true\)/, 'it is set when the request starts');
  assert.match(src, /finally\{if\(!ac\.signal\.aborted\)setBusy\(false\);?\}/, 'and cleared when it settles');
  assert.match(src, /return \{\.\.\.rows,loading:SUMMARIES_ON&&busy\}/, 'the flag only applies to the candidate path');
});

test('the table draws skeleton rows in the real row shape while it loads', () => {
  const src = read('app/member-console.tsx');
  assert.match(src, /indexLoading&&!rows\.length&&Array\.from\(\{length:6\}\)/, 'six skeleton rows, only when there is nothing to show');
  assert.match(src, /aria-hidden="true"/, 'a screen reader is not read six empty rows');
  const css = read('app/member-console.module.css');
  assert.match(css, /\.skeletonRow td\{height:52px\}/, 'the skeleton row keeps the real row height');
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.skeletonBar\{animation:none\}\}/, 'the shimmer stops when motion is reduced');
});
