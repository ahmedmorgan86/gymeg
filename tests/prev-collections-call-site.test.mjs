import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 24 December 2026: the collections ring compares this month against last month. The current-month
// figure was scoped to the branch on screen and last month's was not, so a two-branch club compared
// one branch against both and the ring read low. #1037 fixed that call, but its test only exercised
// collectionsIn() with and without a scope - it never read the call site, so it passed whether or not
// the ring used the scope. This one reads the ring.
const source = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');

test('the ring scopes last month the same way it scopes this month', () => {
  const prev = source.match(/gxPrevCollections=s\?collectionsIn\(s,[^;]*?\)\.total/);
  const month = source.match(/gxMonthTotal=s\?collectionsIn\(s,[^;]*?\):null/);
  assert.ok(prev, 'the previous-month call is where this guard can see it');
  assert.ok(month, 'the current-month call is where this guard can see it');
  for (const [label, call] of [['previous month', prev[0]], ['this month', month[0]]]) {
    assert.match(call, /\{\s*\.\.\.MONEY_SCOPE[^}]*branch[^}]*\}/, `${label} is scoped to the branch on screen`);
  }
});
