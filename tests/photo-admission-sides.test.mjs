process.env.NEXT_PUBLIC_PHOTO_WEBP = '1'; // the admission gate is flag-gated; these tests exercise the ON state
import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {webpOperationOk} from '../app/lib/photo-admission.ts';
import {MEMBER_PHOTO_MAX, MEMBER_PHOTO_SIZE} from '../app/lib/member-photo-input.ts';
import {PRODUCT_PHOTO_SIDE} from '../app/lib/shop.ts';
import {CLUB_IMAGE_SIDE} from '../app/lib/club-design.ts';

/** A real opaque WebP of exactly `side` pixels, shaped like the browser's own output. */
async function webp(side) {
  const buf = await sharp({create: {width: side, height: side, channels: 3, background: {r: 200, g: 100, b: 50}}})
    .webp({quality: 80})
    .toBuffer();
  const value = 'data:image/webp;base64,' + buf.toString('base64');
  assert.ok(value.length <= MEMBER_PHOTO_MAX || side > MEMBER_PHOTO_SIZE, `generated ${side}px webp fits a member slot`);
  return value;
}

test('the member admission slot follows the member photo contract, not an older size', async () => {
  assert.equal(MEMBER_PHOTO_SIZE, 512, 'member photos are 512px square');
  assert.equal(MEMBER_PHOTO_MAX, 96_000, 'member photos stay under the 96,000-char cap');
});

test('a member photo at the real 512px size is admitted', async () => {
  const photo = await webp(MEMBER_PHOTO_SIZE);
  assert.equal(await webpOperationOk({type: 'member.details', id: 'm1', photo}), true, 'member.details 512px webp');
  assert.equal(await webpOperationOk({type: 'member.save', id: 'm1', photo}), true, 'member.save 512px webp');
  assert.equal(await webpOperationOk({type: 'member.photo', id: 'm1', photo}), true, 'member.photo 512px webp');
});

test('a member photo larger than the contract is still rejected', async () => {
  const photo = await webp(MEMBER_PHOTO_SIZE + 1);
  assert.equal(await webpOperationOk({type: 'member.details', id: 'm1', photo}), false, '513px webp is over the side');
});

test('product and club design slots keep their own sides', async () => {
  const product = await webp(PRODUCT_PHOTO_SIDE);
  assert.equal(await webpOperationOk({type: 'shop.product.save', id: 'p1', photo: product}), true, 'product 1024px webp');
  const club = await webp(CLUB_IMAGE_SIDE);
  assert.equal(await webpOperationOk({type: 'design.save', design: {backgroundImage: club, memberImage: null}}), true, 'club 2048px webp');
});
