import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 25 December 2026, measured on the live build at 1112: the members table's colgroup summed to 834
// inside an 816px box, and the actions cell was 95 wide while its contents needed 154 (a 103px button
// and a 40px menu). 77 cells were clipped - 18 by the width, 59 by the actions column alone.
const console_ = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

test('the members table columns fit the 816px box at 1112 and the actions column holds its contents', () => {
  const m = console_.match(/tab==='all'\?\(financial\?\[([\d,]+)\]:\[([\d,]+)\]\)/);
  assert.ok(m, 'the colgroup is where this guard can see it');
  const withMoney = m[1].split(',').map(Number);
  const withoutMoney = m[2].split(',').map(Number);
  assert.equal(withMoney.reduce((a, b) => a + b, 0), 816, `the seven columns sum to ${withMoney.reduce((a, b) => a + b, 0)}, and the box is exactly 816`);
  assert.ok(withoutMoney.reduce((a, b) => a + b, 0) <= 816, 'and so do the six');
  assert.ok(withMoney[withMoney.length - 1] >= 154, 'actions holds a 103px button plus a 40px menu: 154, not 150 (measured 154 needed on the live build)');
});

test('a stacked row takes the height of its cells', () => {
  const rule = css.indexOf('.table-stack table,.table-stack tbody,.table-stack tr{height:auto!important');
  assert.ok(rule > 0, 'the stacked row does not keep a table-row height');
  const open = css.lastIndexOf('@media(max-width:900px){', rule);
  assert.ok(open > 0 && open < rule, 'and the rule sits inside the stacking breakpoint');
});
