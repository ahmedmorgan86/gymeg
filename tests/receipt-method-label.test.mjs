import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p, import.meta.url),'utf8');
test('every payment method a receipt can carry has words',()=>{
  const src=read('app/lib/payment-method.ts');
  for(const key of ['cash','card','transfer','online','app','instapay','wallet']) assert.match(src,new RegExp(`\\b${key}:\\[`),`${key} has a label`);
});
test('the invoice receipt prints the label, not the stored key',()=>{
  const src=read('app/operations.tsx');
  assert.match(src,/paymentMethodLabel\(p\.method,ar\)/,'the receipt line reads the shared label');
  assert.ok(!src.includes('{p?.method??undefined}'),'the raw method key is gone');
});
test('the club board collection split prints labels too',()=>{
  const src=read('app/club-board.tsx');
  assert.match(src,/paymentMethodLabel\(method,ar\)/,'the split reads the shared label');
  assert.ok(!src.includes('<span>{method}</span>'),'the raw method key is gone');
});
test('the member portal payment line prints labels too',()=>{
  const src=read('app/member/member-app.tsx');
  assert.ok(!src.includes(')[p.method]??p.method'),'the inline map with a raw fallback is gone');
  assert.match(src,/paymentMethodLabel\(p\.method,ar\)/,'the portal line reads the shared label');
});
