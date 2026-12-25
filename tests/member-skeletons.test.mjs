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
  // 23 December 2026 (da431c6b): the flag stopped being set at the top of the effect - a
  // synchronous setState in an effect body is a render loop the lint rule rejects - and is derived
  // from the request the hook has heard back from. Same meaning, stated once: skeletons while
  // nothing has arrived for this scope, never on a refresh that already has rows.
  assert.doesNotMatch(src, /setBusy/, 'no effect sets the flag by hand any more');
  assert.match(src, /const\[settledKey,setSettledKey\]=useState<string\|null>\(null\)/, 'the settled request key is the state');
  assert.match(src, /finally\{if\(!ac\.signal\.aborted\)setSettledKey\(owner\+'\|'\+branch\+'\|'\+scope\);?\}/, 'it is written when the request settles, and not after an abort');
  assert.match(src, /const requestKey=owner\+'\|'\+branch\+'\|'\+scope;/, 'the key names the same scope');
  assert.match(src, /return \{\.\.\.rows,loading:SUMMARIES_ON&&settledKey!==requestKey\}/, 'the flag is derived, and only applies to the candidate path');
});

test('the table draws skeleton rows in the real row shape while it loads', () => {
  const src = read('app/member-console.tsx');
  assert.match(src, /indexLoading&&!rows\.length&&Array\.from\(\{length:6\}\)/, 'six skeleton rows, only when there is nothing to show');
  assert.match(src, /aria-hidden="true"/, 'a screen reader is not read six empty rows');
  const css = read('app/member-console.module.css');
  assert.match(css, /\.skeletonRow td\{height:52px\}/, 'the skeleton row keeps the real row height');
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.skeletonBar\{animation:none\}\}/, 'the shimmer stops when motion is reduced');
});
