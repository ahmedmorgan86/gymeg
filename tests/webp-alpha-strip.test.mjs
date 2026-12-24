import {test} from 'node:test';
import assert from 'node:assert/strict';
import {photoDataUrlKind, stripWebpMetadata} from '../app/lib/photo-data-url.ts';

/* A WebP with alpha is an extended file: a VP8X header carrying the flags, an ALPH chunk, then the
   image. stripWebpMetadata rebuilds the file around the image chunk alone, which dropped VP8X and
   ALPH and turned every transparent pixel black - measured on a product photo uploaded on 24
   December, where the stored data URL held a single VP8 chunk and a corner of rgb(0,0,0,255). */

function chunk(tag, bytes) {
  const size = bytes.length;
  const out = Buffer.alloc(8 + size + (size & 1));
  out.write(tag, 0, 'ascii');
  out.writeUInt32LE(size, 4);
  Buffer.from(bytes).copy(out, 8);
  return out;
}

function riff(chunks) {
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'ascii');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'ascii');
  return Buffer.concat([head, body]);
}

const url = (buf) => 'data:image/webp;base64,' + buf.toString('base64');

test('an extended WebP with alpha is returned untouched', () => {
  const value = url(riff([chunk('VP8X', [0x10, 0, 0, 0, 0, 0, 0, 0, 0, 0]), chunk('ALPH', [0, 0, 0, 0]), chunk('VP8 ', [1, 2, 3, 4])]));
  assert.equal(stripWebpMetadata(value), value, 'alpha chunks must survive the strip');
});

test('a plain WebP still loses its metadata chunks', () => {
  const value = url(riff([chunk('VP8 ', [1, 2, 3, 4]), chunk('EXIF', [9, 9, 9, 9])]));
  const out = stripWebpMetadata(value);
  assert.notEqual(out, value, 'metadata is still stripped from a simple file');
  const raw = Buffer.from(out.split(',')[1], 'base64');
  assert.equal(raw.toString('ascii', 0, 4), 'RIFF');
  assert.equal(raw.toString('ascii', 8, 12), 'WEBP');
  assert.equal(raw.toString('ascii', 12, 16), 'VP8 ');
  assert.equal(raw.includes('EXIF'), false, 'EXIF is gone');
});

test('an extended WebP keeps its alpha and loses its metadata', () => {
  const value = url(riff([chunk('VP8X', [0x10, 0, 0, 0, 0x3f, 0x01, 0, 0x3f, 0x01, 0]), chunk('ALPH', [0, 0, 0, 0]), chunk('VP8 ', [1, 2, 3, 4]), chunk('EXIF', [9, 9])]));
  const out = stripWebpMetadata(value);
  assert.notEqual(out, value, 'the metadata is stripped');
  const raw = Buffer.from(out.split(',')[1], 'base64');
  assert.equal(raw.toString('ascii', 12, 16), 'VP8X', 'the extended header survives');
  assert.equal(raw[20] & 0x10, 0x10, 'the alpha flag is still set');
  assert.equal(raw[20] & 0x08, 0, 'the EXIF flag is cleared');
  assert.equal(raw.toString('ascii', 30, 34), 'ALPH', 'the alpha chunk survives');
  assert.equal(raw.includes('EXIF'), false, 'EXIF is gone');
  assert.equal(raw.readUInt32LE(4), raw.length - 8, 'the riff size is recomputed');
});

test('the validator accepts a transparent container and still refuses an unsupported flag', () => {
  const vp8 = (w, h) => { const b = Buffer.alloc(10); b[0] = 0x10; b[3] = 0x9d; b[4] = 0x01; b[5] = 0x2a; b[6] = w & 255; b[7] = (w >> 8) & 0x3f; b[8] = h & 255; b[9] = (h >> 8) & 0x3f; return b; };
  const vp8x = (flags, w, h) => { const p = Buffer.alloc(10); p[0] = flags; p[4] = (w - 1) & 255; p[5] = ((w - 1) >> 8) & 255; p[6] = ((w - 1) >> 16) & 255; p[7] = (h - 1) & 255; p[8] = ((h - 1) >> 8) & 255; p[9] = ((h - 1) >> 16) & 255; return p; };
  const transparent = url(riff([chunk('VP8X', vp8x(0x10, 320, 320)), chunk('ALPH', Buffer.alloc(64, 0)), chunk('VP8 ', vp8(320, 320))]));
  assert.equal(photoDataUrlKind(transparent, 90000, 1024), 'webp', 'a transparent photo is admissible');
  const animated = url(riff([chunk('VP8X', vp8x(0x12, 320, 320)), chunk('ALPH', Buffer.alloc(64, 0)), chunk('VP8 ', vp8(320, 320))]));
  assert.equal(photoDataUrlKind(animated, 90000, 1024), null, 'animation is still refused');
  const noAlphaChunk = url(riff([chunk('VP8X', vp8x(0x10, 320, 320)), chunk('VP8 ', vp8(320, 320))]));
  assert.equal(photoDataUrlKind(noAlphaChunk, 90000, 1024), null, 'an alpha flag with no ALPH chunk is refused');
});

test('an ICC profile is removed with its flag, and the result still passes admission', () => {
  /* The flag byte has to agree with the container: keeping the ICC bit (0x20) after dropping the ICCP
     chunk produced a header that contradicted the file, and the validator refused the stripped result. */
  const vp8 = (w, h) => { const b = Buffer.alloc(10); b[0] = 0x10; b[3] = 0x9d; b[4] = 0x01; b[5] = 0x2a; b[6] = w & 255; b[7] = (w >> 8) & 0x3f; b[8] = h & 255; b[9] = (h >> 8) & 0x3f; return b; };
  const vp8x = (flags, w, h) => { const p = Buffer.alloc(10); p[0] = flags; p[4] = (w - 1) & 255; p[5] = ((w - 1) >> 8) & 255; p[6] = ((w - 1) >> 16) & 255; p[7] = (h - 1) & 255; p[8] = ((h - 1) >> 8) & 255; p[9] = ((h - 1) >> 16) & 255; return p; };
  const withIcc = url(riff([chunk('VP8X', vp8x(0x20, 320, 320)), chunk('ICCP', Buffer.alloc(128, 7)), chunk('VP8 ', vp8(320, 320))]));
  assert.equal(photoDataUrlKind(withIcc, 90000, 1024), null, 'raw ICC is refused');
  const clean = stripWebpMetadata(withIcc);
  const raw = Buffer.from(clean.split(',')[1], 'base64');
  assert.equal(raw.includes('ICCP'), false, 'the profile is gone');
  assert.equal(raw[20] & 0x20, 0, 'the ICC flag is cleared');
  assert.equal(raw[20] & 0x10, 0, 'no alpha flag without an ALPH chunk');
  assert.equal(photoDataUrlKind(clean, 90000, 1024), 'webp', 'the stripped file is admissible');
});
