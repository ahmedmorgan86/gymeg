import { createHmac, randomBytes } from 'node:crypto';

// Two sign-ups for the same person are collapsed into one in-flight attempt, and the
// key that identifies "the same person" includes their password. A plain sha256 of that
// key would be an unsalted fast hash of a password, which is the shape of a stolen
// password database even when nothing is stored: the digest sits in a Map for the length
// of the request. Keying the hash with a secret generated per process makes the digest
// useless to anyone who is not this process, and the value never leaves memory.
const FINGERPRINT_KEY = randomBytes(32);

/** A stable, process-local key for one sign-up attempt. Never stored, never compared across processes. */
export function sessionFingerprint(email: string, password: string, name: string): string {
  return createHmac('sha256', FINGERPRINT_KEY)
    .update(email.toLowerCase() + '\u0000' + password + '\u0000' + name.trim())
    .digest('hex');
}
