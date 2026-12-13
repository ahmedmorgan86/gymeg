// Support request ids: 20 characters from a 62-letter alphabet.
//
// 256 is not a multiple of 62, so folding a random byte with % alone makes the first
// eight letters (indices 0-7) reachable five times per 256 values and the rest four
// times: an id built that way is slightly more likely to start with A-H. A byte that
// lands in that tail is rejected and another one is drawn instead, which leaves every
// letter equally likely.
export const SUPPORT_REQUEST_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** Bytes at or above this value would bias the modulo, so they are drawn again. */
export const SUPPORT_REQUEST_BYTE_LIMIT = 256 - (256 % SUPPORT_REQUEST_ALPHABET.length);

/**
 * Build an id from successive chunks of random bytes. `chunk` is a function so a
 * caller can supply more bytes when a draw is rejected, and a test can supply exact
 * bytes. The result is always exactly `length` characters.
 */
export function encodeSupportRequestId(chunk: () => Uint8Array, length = 20): string {
  if (!Number.isInteger(length) || length < 1) throw new RangeError('length must be a positive integer');
  let id = '';
  while (id.length < length) {
    for (const byte of chunk()) {
      if (byte >= SUPPORT_REQUEST_BYTE_LIMIT) continue;
      id += SUPPORT_REQUEST_ALPHABET[byte % SUPPORT_REQUEST_ALPHABET.length];
      if (id.length === length) break;
    }
  }
  return id;
}
