// 23 December 2026: pressing «الاشتراكات والمستحقات» dropped the panel from 4,147 to 1,432
// characters within 60ms and left it there for 2.5 seconds with nothing on screen - every other
// section had a skeleton, this one did not. These checks pin the shape it now holds while the
// first page of the dues table is in flight.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the dues table holds six skeleton rows while its first page loads', () => {
  const page = read('app/operations.tsx');
  assert.match(page, /duesStrict&&!duesHook\.failed\?Array\.from\(\{length:6\}/, 'six rows, only while the fetch is in flight');
  assert.match(page, /className=\{styles\.duesSkeletonRow\}/, 'the row carries the skeleton shape');
  assert.match(page, /className=\{styles\.duesSkeletonBar\}/, 'and so does each cell');
  assert.match(page, /aria-hidden="true"/, 'a screen reader is not read six empty rows');
});

test('the skeleton is gone once the rows land, and stays away after a failure', () => {
  const page = read('app/operations.tsx');
  assert.match(page, /:\(duesStrict\?\[\]:dueRows\)\.map\(/, 'the real rows take the body back');
  assert.match(page, /duesHook\.failed\?/, 'a failed fetch shows the retry line instead of a skeleton that never ends');
  assert.match(page, /جارٍ التحميل…|جارٍ التحميل/, 'and the status line still says it is loading');
});

test('the bars shimmer, and stop for anyone who asked for reduced motion', () => {
  const css = read('app/operations.module.css');
  assert.match(css, /\.duesSkeletonRow td\{height:52px\}/);
  assert.match(css, /@keyframes duesSkeletonShimmer/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.duesSkeletonBar\{animation:none\}\}/);
});
