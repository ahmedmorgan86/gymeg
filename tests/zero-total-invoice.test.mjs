import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
// A package fully covered by a fixed discount comes out at zero. The club must read «مجاني», not a 0.00 total.
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('a zero-total invoice reads free in both places the club sees the total',()=>{
  assert.match(read('app/operations.tsx'),/i\.total===0\?t\('مجاني','Free'\):money\(i\.total\)/);
  assert.match(read('app/member-console.tsx'),/i\.total===0\?t\('مجاني','Free'\):money\(p\.state,i\.total,ar\)/);
});
