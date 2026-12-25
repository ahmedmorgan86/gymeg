import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 24 December 2026, measured on the live build: the member's renewal form refused an over-payment
// with the browser's own English bubble ("Value must be less than or equal to 500"), because the
// paid field carried a native max. The Arabic sentence the product wrote never reached the reader,
// and the outstanding line printed a negative figure (-400.00) with no explanation.
const src = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');

test('the paid field carries no native max, so the browser cannot answer in English', () => {
  const field = src.slice(src.indexOf('name="paid"'), src.indexOf('/>', src.indexOf('name="paid"')));
  assert.ok(field.length > 0, 'the paid field is still where this guard can see it');
  assert.ok(!/\bmax=/.test(field), 'a native max is back on the paid field: the browser bubble replaces the product sentence');
});

test('the cap travels from the pricing panel and the form refuses in the page language', () => {
  assert.match(src, /type="hidden" name="payCap"/, 'the cap is published to the form');
  // 25 December 2026: the guard reads `cap`, which falls back to the package price when advance
  // credit covers the price (payCap comes out 0 there and the check used to be skipped entirely).
  assert.match(src, /name="priceCap"/, 'the package price travels too, for the case credit covers it');
  assert.match(src, /const cap=payCap>0\?payCap:priceCap;/, 'the cap falls back to the price');
  assert.match(src, /paidMinor>cap\)\{setError\(t\(`المبلغ المدفوع أكبر من سعر الباقة/, 'the refusal is an Arabic sentence naming the price');
  assert.match(src, /قلّل المبلغ لحد السعر أو أقل/, 'and it says what to do');
});

test('the outstanding figure is never printed as a negative', () => {
  assert.ok(
    !/money\(p\.state,pricing\.total-Math\.round\(Number\(paid\)\*100\),ar\)/.test(src),
    'the outstanding line subtracts blindly again and can print a negative amount',
  );
  assert.match(src, /money\(p\.state,Math\.max\(0,pricing\.total-Math\.round\(Number\(paid\)\*100\)\),ar\)/, 'it floors at zero');
});
