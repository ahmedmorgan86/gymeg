import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {reportLogo} from '../app/lib/report-logo.ts';

// The full report embeds the club logo as base64. On the live club that logo is an 800,704-byte
// PNG and it made up 1,067,630 of the document's 1,291,184 bytes - 82.7% of a report whose rows
// were 16.9%. The document is built from a scaled copy now; the stored logo is untouched.

async function logo(size, noise) {
  const pixels = Buffer.alloc(size * size * 3);
  for (let i = 0; i < pixels.length; i += 1) pixels[i] = noise ? (i * 37) % 256 : 90;
  const png = await sharp(pixels, {raw: {width: size, height: size, channels: 3}}).png().toBuffer();
  return {data: `data:image/png;base64,${png.toString('base64')}`, bytes: png.length};
}

test('a large logo comes back small enough for a document, and is still a PNG', async () => {
  const big = await logo(800, true);
  const out = await reportLogo(big.data);
  assert.ok(out, 'the logo came back null');
  const bytes = Buffer.from(out.slice('data:image/png;base64,'.length), 'base64');
  const meta = await sharp(bytes).metadata();
  assert.ok(meta.width <= 128 && meta.height <= 128, `still ${meta.width}x${meta.height}`);
  assert.ok(bytes.length < big.bytes / 4, `${bytes.length} bytes from ${big.bytes} - not a real reduction`);
});

test('a small logo is not enlarged', async () => {
  const small = await logo(64, false);
  const out = await reportLogo(small.data);
  const meta = await sharp(Buffer.from(out.slice('data:image/png;base64,'.length), 'base64')).metadata();
  assert.equal(meta.width, 64, 'a 64px logo must stay 64px, not be blown up to 128');
});

test('a value that is not a data-URL PNG comes back as null, so the caller keeps its own', async () => {
  assert.equal(await reportLogo('https://example.test/logo.png'), null);
  assert.equal(await reportLogo('data:image/jpeg;base64,AAAA'), null);
  assert.equal(await reportLogo(null), null);
});
