import {createHash} from 'node:crypto';

/** Server-only: the digest of the exact sentence stored on the consent record. */
export function consentTextHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}
