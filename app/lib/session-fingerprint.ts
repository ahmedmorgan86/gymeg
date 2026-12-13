import { createHmac, randomBytes } from 'node:crypto';

// Two sign-ups for the same person are collapsed into one in-flight attempt. The key that
// identifies "the same person" is the address and the name they typed, never the password:
// a password hashed with any fast digest is still a password in a digest, and the digest
// only needs to answer "is this the same submission again" for a few seconds.
//
// The hash is keyed with a secret generated once per process so the digest is useless to
// anyone outside this process, and the value never leaves memory.
const FINGERPRINT_KEY = randomBytes(32);

/** A stable, process-local key for one sign-up attempt. Never stored, never compared across processes. */
export function sessionFingerprint(email: string, name: string): string {
  return createHmac('sha256', FINGERPRINT_KEY)
    .update(email.toLowerCase() + '\u0000' + name.trim())
    .digest('hex');
}
