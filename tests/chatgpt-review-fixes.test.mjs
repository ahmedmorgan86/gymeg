import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../app/gymeg-design.css',import.meta.url),'utf8');
test('small purple text uses contrast-safe tokens',()=>{
  assert.match(css,/--gx-purple-text:#A78BFA/);
  assert.match(css,/--gx-purple-text:#6D28D9/);
  assert.match(css,/--gx-cyan-text:#0E7490/);
});
test('money uses tabular numbers',()=>{
  assert.match(css,/font-variant-numeric:tabular-nums/);
});
