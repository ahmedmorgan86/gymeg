process.env.NEXT_PUBLIC_PHOTO_WEBP = '1'; // WebP admission is flag-gated; these tests exercise the ON state (the OFF state is tests/photo-webp-gate.test.mjs)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {photoDataUrlKind,stripWebpMetadata} from '../app/lib/photo-data-url.ts';
import {applyOperation, emptyState} from '../app/lib/domain.ts';
import {validateBackup} from '../app/lib/backup.ts';
import {productSchema} from '../app/lib/shop.ts';
import {clubDesignSchema, defaultClubDesign} from '../app/lib/club-design.ts';
import {MEMBER_PHOTO_MAX, MEMBER_PHOTO_SIZE} from '../app/lib/member-photo-input.ts';

// Synthetic fixtures only (generated gradients and noise, no real photo).
async function face(w = 320, h = 320) {
  const buf = Buffer.alloc(w * h * 3); let s = 7;
  for (let i = 0; i < buf.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; buf[i] = ((i / 3 % w) * 255 / w + (s % 40)) & 255; }
  return sharp(buf, {raw: {width: w, height: h, channels: 3}});
}
const url = (mime, b) => `data:${mime};base64,` + b.toString('base64');
const webp = async (w, h, o = {quality: 85}) => url('image/webp', await (await face(w, h)).webp(o).toBuffer());
const jpeg = async (w, h, q = 85) => url('image/jpeg', await (await face(w, h)).jpeg({quality: q}).toBuffer());
const K = (v, max = MEMBER_PHOTO_MAX, side = MEMBER_PHOTO_SIZE) => photoDataUrlKind(v, max, side);

test('real encoder output is accepted: lossy WebP, lossless WebP, JPEG', async () => {
  assert.equal(K(await webp(320, 320)), 'webp');
  assert.equal(K(await webp(320, 320, {lossless: true})), 'webp');
  assert.equal(K(await jpeg(320, 320)), 'jpeg');
});
test('WebP is rejected on bytes, not on prefix', async () => {
  const good = await webp(320, 320), raw = Buffer.from(good.split(',')[1], 'base64');
  const re = (b) => url('image/webp', b);
  assert.equal(K('data:image/webp;base64,UklGR' + 'A'.repeat(2000)), null, 'prefix-only fake');
  assert.equal(K(re(raw.subarray(0, raw.length - 10))), null, 'truncated');
  assert.equal(K(re(Buffer.concat([raw, Buffer.from([0, 0, 0, 0])]))), null, 'trailing bytes');
  const sizeBad = Buffer.from(raw); sizeBad.writeUInt32LE(raw.length, 4); assert.equal(K(re(sizeBad)), null, 'RIFF size wrong');
  const wrongTag = Buffer.from(raw); wrongTag.write('AVIF', 8); assert.equal(K(re(wrongTag)), null, 'not WEBP');
  const chunkBad = Buffer.from(raw); chunkBad.writeUInt32LE(raw.readUInt32LE(16) + 2, 16); assert.equal(K(re(chunkBad)), null, 'chunk size does not close file');
  const sig = Buffer.from(raw); sig[23] = 0; assert.equal(K(re(sig)), null, 'bad VP8 start code');
  assert.equal(K(good.replace('data:image/webp', 'data:image/png')), null, 'wrong mime');
  assert.equal(K(good.slice(0, -1) + '!'), null, 'non-base64 char');
  assert.equal(K(good + '='), null, 'bad padding');
});
test('WebP carrying metadata is refused, and a transparent one is accepted', async () => {
  const withExif = await (await face()).webp({quality: 85}).withMetadata({exif: {IFD0: {Copyright: 'x'}}}).toBuffer();
  assert.equal(withExif.subarray(12, 16).toString(), 'VP8X', 'fixture really is extended');
  assert.equal(K(url('image/webp', withExif)), null);
  /* A product photo with a transparent background is a supported result: the container is checked,
     not refused for carrying alpha. */
  const alpha = await sharp({create: {width: 320, height: 320, channels: 4, background: {r: 1, g: 2, b: 3, alpha: .5}}}).webp().toBuffer();
  assert.equal(alpha.subarray(12, 16).toString(), 'VP8X', 'the alpha fixture is extended');
  assert.equal(K(url('image/webp', alpha)), 'webp');
});
test('dimension and cap bounds', async () => {
  assert.equal(K(await webp(513, 512)), null);
  assert.equal(K(await webp(512, 513)), null);
  assert.equal(K(await webp(100, 100)), 'webp', 'smaller than the contract side is fine');
  const w = await webp(512, 512);
  assert.equal(K(w, w.length - 1), null, 'cap is a hard limit');
  assert.equal(K(w, w.length), 'webp');
});
test('JPEG decision is IDENTICAL to the legacy prefix rule (never rejects what legacy accepted)', async () => {
  const legacy = (v, max) => typeof v === 'string' && v.length <= max && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(v);
  const corpus = [await jpeg(320, 320), await jpeg(64, 64, 30), 'data:image/jpeg;base64,/9j/AAAA', 'data:image/jpeg;base64,/9j/AA=', 'data:image/jpeg;base64,/9j/', 'data:image/jpeg;base64,xxxx', 'data:image/png;base64,iVBORw0KGgo=', '', 5, null, undefined, 'data:image/jpeg;base64,/9j/' + 'A'.repeat(MEMBER_PHOTO_MAX)];
  for (const v of corpus) for (const max of [100, MEMBER_PHOTO_MAX]) assert.equal(K(v, max, 320) === 'jpeg', legacy(v, max), String(v).slice(0, 40));
});
const NOW = '2026-11-22T10:00:00Z';
test('domain, backup, shop and club design accept real WebP and still accept JPEG', async () => {
  for (const photo of [await webp(320, 320), await jpeg(320, 320)]) {
    const s = applyOperation(emptyState(), {type: 'member.save', branch: 'main', name: 'Synthetic', phone: '', joined: '2026-10-01', expires: '2026-12-01', photo}, NOW, 'T', randomUUID);
    assert.equal(s.members[0].photo, photo);
    const s2 = applyOperation(s, {type: 'member.photo', branch: 'main', id: s.members[0].id, photo: null}, NOW, 'T', randomUUID);
    assert.equal(s2.members[0].photo, undefined);
    const s3 = applyOperation(s2, {type: 'member.photo', branch: 'main', id: s.members[0].id, photo}, NOW, 'T', randomUUID);
    assert.equal(s3.members[0].photo, photo);
    validateBackup(JSON.parse(JSON.stringify(s3)));
  }
  const bad = 'data:image/webp;base64,UklGR' + 'A'.repeat(2000);
  assert.throws(() => applyOperation(emptyState(), {type: 'member.save', branch: 'main', name: 'S', phone: '', joined: '2026-10-01', expires: '2026-12-01', photo: bad}, NOW, 'T', randomUUID));
  const st = applyOperation(emptyState(), {type: 'member.save', branch: 'main', name: 'S', phone: '', joined: '2026-10-01', expires: '2026-12-01'}, NOW, 'T', randomUUID);
  st.members[0].photo = bad;
  assert.throws(() => validateBackup(JSON.parse(JSON.stringify(st))), 'backup restore rejects a fake WebP');
  const d = {...defaultClubDesign(), backgroundImage: await webp(320, 320)};
  assert.ok(clubDesignSchema.safeParse(d).success);
  assert.ok(!clubDesignSchema.safeParse({...defaultClubDesign(), backgroundImage: bad}).success);
});

// --- VP8X containers: Chrome's canvas encoder wraps an opaque still in an extended container, so the
// validator accepts VP8X only when it declares nothing extra and the image chunk closes the file.
const u32 = (n) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]);
const chunk = (tag, payload) => Buffer.concat([Buffer.from(tag, 'latin1'), u32(payload.length), payload, Buffer.from(payload.length % 2 ? [0] : [])]);
const vp8Payload = (w, h) => { const b = Buffer.alloc(10); b[0] = 0x10; b[3] = 0x9d; b[4] = 0x01; b[5] = 0x2a; b[6] = w & 255; b[7] = (w >> 8) & 0x3f; b[8] = h & 255; b[9] = (h >> 8) & 0x3f; return b; };
const vp8x = (flags, w, h) => { const p = Buffer.alloc(10); p[0] = flags; p[4] = (w - 1) & 255; p[5] = ((w - 1) >> 8) & 255; p[6] = ((w - 1) >> 16) & 255; p[7] = (h - 1) & 255; p[8] = ((h - 1) >> 8) & 255; p[9] = ((h - 1) >> 16) & 255; return p; };
const riff = (chunks) => { const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...chunks]); return Buffer.concat([Buffer.from('RIFF', 'latin1'), u32(body.length), body]); };
const plainVp8x = () => url('image/webp', riff([chunk('VP8X', vp8x(0, 320, 320)), chunk('VP8 ', vp8Payload(320, 320))]));

test('a plain VP8X container is accepted, and a flag with no chunk to back it is not', () => {
  assert.equal(K(plainVp8x()), 'webp');
  /* The alpha flag now passes when an ALPH chunk backs it, so on its own it is an inconsistent file. */
  for (const [flag, label] of [[0x10, 'alpha flag without an ALPH chunk'], [0x02, 'animation'], [0x08, 'exif'], [0x04, 'xmp'], [0x20, 'icc']]) {
    const bad = url('image/webp', riff([chunk('VP8X', vp8x(flag, 320, 320)), chunk('VP8 ', vp8Payload(320, 320))]));
    assert.equal(K(bad), null, label);
  }
  const withAlpha = url('image/webp', riff([chunk('VP8X', vp8x(0x10, 320, 320)), chunk('ALPH', Buffer.alloc(64, 0)), chunk('VP8 ', vp8Payload(320, 320))]));
  assert.equal(K(withAlpha), 'webp', 'alpha flag with a real ALPH chunk');
  const alphaTruncated = url('image/webp', riff([chunk('VP8X', vp8x(0x10, 320, 320)), chunk('ALPH', Buffer.alloc(64, 0))]));
  assert.equal(K(alphaTruncated), null, 'an ALPH chunk with no image behind it');
});

test('a VP8X container with a trailing chunk, a wrong canvas size or a truncated tail is rejected', () => {
  const trailing = url('image/webp', riff([chunk('VP8X', vp8x(0, 320, 320)), chunk('VP8 ', vp8Payload(320, 320)), chunk('EXIF', Buffer.alloc(6))]));
  assert.equal(K(trailing), null, 'trailing chunk');
  const huge = url('image/webp', riff([chunk('VP8X', vp8x(0, 5000, 5000)), chunk('VP8 ', vp8Payload(320, 320))]));
  assert.equal(K(huge), null, 'canvas above the cap');
  const plain = plainVp8x();
  assert.equal(K(plain.slice(0, -40)), null, 'truncated');
  assert.equal(K(plain.slice(0, plain.length - 8) + 'AAAA'), null, 'tampered tail');
});

test('the encoder strip drops ICC, EXIF and XMP, keeps ALPH, and leaves a container that passes', () => {
  const withIcc = riff([chunk('VP8X', vp8x(0x20, 320, 320)), chunk('ICCP', Buffer.alloc(128, 7)), chunk('VP8 ', vp8Payload(320, 320))]);
  assert.equal(K(url('image/webp', withIcc)), null, 'raw VP8X with ICC is refused');
  const clean = stripWebpMetadata(url('image/webp', withIcc));
  assert.equal(K(clean), 'webp', 'stripped output is accepted');
  const bytes = Buffer.from(clean.split(',')[1], 'base64');
  assert.equal(bytes.slice(0, 4).toString('latin1'), 'RIFF');
  assert.equal(bytes.slice(8, 12).toString('latin1'), 'WEBP');
  assert.equal(bytes.slice(12, 16).toString('latin1'), 'VP8X', 'the extended header survives');
  assert.equal(bytes.slice(30, 34).toString('latin1'), 'VP8 ', 'the image chunk follows it');
  assert.equal(bytes.includes(Buffer.from('ICCP', 'latin1')), false, 'the ICC profile is gone');
  assert.equal(bytes[20] & 0x20, 0, 'the ICC flag is cleared');
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8, 'riff size recomputed');
  for (const extra of [['ALPH', 4], ['EXIF', 6], ['XMP ', 8]]) {
    const bad = riff([chunk('VP8X', vp8x(0x10, 320, 320)), chunk(extra[0], Buffer.alloc(extra[1])), chunk('VP8 ', vp8Payload(320, 320))]);
    assert.equal(K(stripWebpMetadata(url('image/webp', bad))), 'webp', extra[0] + ' dropped');
  }
  /* An animation is refused, not rebuilt into a still: the frames are the file. */
  const animated = url('image/webp', riff([chunk('VP8X', vp8x(0x02, 320, 320)), chunk('ANIM', Buffer.alloc(6)), chunk('VP8 ', vp8Payload(320, 320))]));
  assert.equal(stripWebpMetadata(animated), animated, 'an animation is left untouched');
  assert.equal(K(animated), null, 'and still refused');
  assert.equal(stripWebpMetadata('data:image/jpeg;base64,abc'), 'data:image/jpeg;base64,abc', 'non-WebP untouched');
  assert.equal(stripWebpMetadata('nonsense'), 'nonsense', 'junk untouched');
});
