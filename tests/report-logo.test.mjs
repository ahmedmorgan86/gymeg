import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {reportLogo} from '../app/lib/report-logo.ts';

// The full report embeds the club logo as base64. On the live club that logo is an 800,704-byte
// PNG and it made up 1,067,630 of the document's 1,291,184 bytes - 82.7% of a report whose rows
// were 16.9%. The document is built from a scaled copy now; the stored logo is untouched.
//
// The fixture is a photograph-like image, not a flat colour or a ramp: a smooth gradient
// compresses to a few kilobytes and a re-encode of it can come out *larger*, which says nothing
// about a real logo and made this test fail for the wrong reason on 2026-12-22.

async function logo(size, detail) {
  const pixels = Buffer.alloc(size * size * 3);
  let seed = 12345;
  for (let i = 0; i < pixels.length; i += 1) {
    // Deterministic pseudo-noise, so a failure reproduces byte for byte.
    seed = (seed * 1103515245 + 12345) % 2147483648;
    pixels[i] = detail ? seed % 256 : 90;
  }
  const png = await sharp(pixels, {raw: {width: size, height: size, channels: 3}}).png().toBuffer();
  return {data: `data:image/png;base64,${png.toString('base64')}`, bytes: png.length};
}

const decode = (dataUrl) => Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');

test('a large logo comes back small enough for a document, and is still a PNG', async () => {
  const big = await logo(512, true);
  const out = await reportLogo(big.data);
  assert.ok(out, 'the logo came back null');
  const bytes = decode(out);
  const meta = await sharp(bytes).metadata();
  assert.equal(meta.format, 'png', `came back as ${meta.format}`);
  assert.ok(meta.width <= 128 && meta.height <= 128, `still ${meta.width}x${meta.height}`);
  // A quarter of the input is not the bar: noise is the worst case for PNG, and a 512px noise
  // image re-encoded at 128px came to 14,406 bytes from 37,065 - a 61% cut, not 75%. What the
  // document needs is a copy small enough to stop dominating it, so the bar is an absolute one:
  // a 128px PNG over 32KB is a defect whatever the input was.
  assert.ok(bytes.length <= 32 * 1024, `${bytes.length} bytes - a 128px logo should not need 32KB`);
  assert.ok(bytes.length < big.bytes, `${bytes.length} bytes from ${big.bytes} - the copy is not smaller`);
});

test('a small logo is not enlarged', async () => {
  const small = await logo(64, true);
  const out = await reportLogo(small.data);
  const meta = await sharp(decode(out)).metadata();
  assert.equal(meta.width, 64, 'a 64px logo must stay 64px, not be blown up to 128');
});

test('a logo that cannot get smaller comes back unchanged, so the document never grows', async () => {
  const flat = await logo(128, false);
  const out = await reportLogo(flat.data);
  const bytes = decode(out);
  assert.ok(bytes.length <= flat.bytes, `${bytes.length} bytes from ${flat.bytes} - the copy made it bigger`);
  const meta = await sharp(bytes).metadata();
  assert.ok(meta.width <= 128 && meta.height <= 128);
});

test('a value that is not a data-URL PNG comes back as null, so the caller keeps its own', async () => {
  assert.equal(await reportLogo('https://example.test/logo.png'), null);
  assert.equal(await reportLogo('data:image/jpeg;base64,AAAA'), null);
  assert.equal(await reportLogo(null), null);
});
