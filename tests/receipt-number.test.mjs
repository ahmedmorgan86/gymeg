import test from 'node:test';
import assert from 'node:assert/strict';
import {receiptNumber} from '../app/lib/receipt-number.ts';

test('a row created in the app shows a short receipt code', () => {
  assert.equal(receiptNumber('8f14e45f-ceea-467f-a1c2-9b4d5e6f7a80'), '#8F14E45F');
});

test('an imported row shows the number the club already wrote on paper', () => {
  assert.equal(receiptNumber('legacy:["main","gymegdemo","payments","Y011"]'), 'Y011');
  assert.equal(receiptNumber('legacy:["main","gymegdemo","payments","Y012"]'), 'Y012');
});

test('a plain id is shown unchanged, never replaced with an invented number', () => {
  assert.equal(receiptNumber('Y013'), 'Y013');
  assert.equal(receiptNumber(''), '');
});

test('a malformed legacy path falls back to the raw value instead of throwing', () => {
  assert.equal(receiptNumber('legacy:[not json'), 'legacy:[not json');
  assert.equal(receiptNumber('legacy:["main","payments"]'), 'payments');
  assert.equal(receiptNumber('legacy:["main","payments",""]'), 'legacy:["main","payments",""]');
});
