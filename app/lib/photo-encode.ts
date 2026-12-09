import {photoDataUrlKind, photoWebpEnabled, stripWebpMetadata} from './photo-data-url.ts';

/** Shared client-side encoder for every upload surface that shrinks a picture before it is stored.
 *
 * WebP first, then the surface's own JPEG ladder. The WebP ladder starts a rung higher than JPEG because at the
 * same quality setting it is smaller, so the same character cap buys more signal (measured in Chrome on real photo
 * content at 320px: WebP q0.90 came out below today's JPEG q0.85 while carrying 2.2-3.6 dB more signal).
 *
 * Every candidate goes through the same byte validator the server uses, so a browser that cannot encode WebP (it
 * returns PNG) simply falls through to the JPEG ladder and the surface behaves exactly as it did before. The cap is
 * the caller's, unchanged; nothing here touches dimensions or cropping.
 */
export function encodePhotoLadder(
  canvas: {toDataURL(type?: string, quality?: number): string},
  opts: {maxChars: number; maxSide: number; jpeg: readonly number[]; webp?: readonly number[]},
): string {
  const maxChars = opts.maxChars;
  const accept = (value: string, kind: 'webp' | 'jpeg') =>
    value.length <= maxChars && photoDataUrlKind(value, maxChars, opts.maxSide) === kind;
  if (photoWebpEnabled()) {
    for (const quality of opts.webp ?? [0.9, 0.8, 0.7]) {
      const value = stripWebpMetadata(canvas.toDataURL('image/webp', quality));
      if (accept(value, 'webp')) return value;
    }
  }
  for (const quality of opts.jpeg) {
    const value = canvas.toDataURL('image/jpeg', quality);
    if (accept(value, 'jpeg')) return value;
  }
  throw Error('photoSize');
}
