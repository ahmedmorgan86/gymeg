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

test('a plain paper-like id is shown unchanged', () => {
  // Superseded on 15 December: a plain id used to be shown unchanged in every case. That left
  // imported rows reading `sample-full-main-...-payment-0` on the Collections screen, which is
  // an internal key and not a receipt. Paper-like ids still pass through untouched.
  assert.equal(receiptNumber('Y013'), 'Y013');
  assert.equal(receiptNumber('INV-2026-01'), 'INV-2026-01');
  assert.equal(receiptNumber(''), '');
});

test('an imported or generated id shows a short stable code instead of the raw key', () => {
  const ids = [
    'sample-full-main-scenarios-v2-15',
    'sample-full-main-showcase-v3-2026-12-05-payment-0',
    'sample-full-main-product-0-sale',
  ];
  for (const id of ids) {
    const shown = receiptNumber(id);
    assert.match(shown, /^#[0-9A-F]{6}$/, `${id} should show a short code, got ${shown}`);
    assert.equal(receiptNumber(id), shown, 'the same row must show the same number every time');
  }
  const codes = new Set(ids.map((id) => receiptNumber(id)));
  assert.equal(codes.size, ids.length, 'two different rows must not collide');
  assert.notEqual(receiptNumber('sample-full-main-product-0-sale'), receiptNumber('sample-full-main-product-1-sale'));
});

test('a malformed legacy path never throws, and never reaches the screen as a raw key', () => {
  // Superseded on 15 December, same reason as above: a raw `legacy:[...]` string is an internal
  // key, so a path that cannot be read shows a short code rather than the key itself.
  assert.match(receiptNumber('legacy:[not json'), /^#[0-9A-F]{6}$/);
  assert.equal(receiptNumber('legacy:["main","payments"]'), 'payments');
  assert.match(receiptNumber('legacy:["main","payments",""]'), /^#[0-9A-F]{6}$/);
});
