// Shared authorization for the cron routes. Two mechanisms are in use and both
// must keep working: Vercel Cron sends `Authorization: Bearer $CRON_SECRET`, and
// the GitHub Actions scheduler sends a token the database validates through
// gymos.messaging_cron_valid. Neither secret is ever logged.
import {timingSafeEqual} from 'node:crypto';
import {getPool} from './database';

function secretEquals(presented: string, expected: string) {
  const a = Buffer.from(presented), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function legacyTokenValid(presented: string) {
  if (!/^[a-f0-9]{64}$/.test(presented)) return false;
  try {
    return Boolean((await getPool().query('SELECT gymos.messaging_cron_valid($1) AS valid', [presented])).rows[0]?.valid);
  } catch {
    return false;
  }
}

/** True when the request carries either the deployment secret or a valid scheduler token. */
export async function cronAuthorized(request: Request) {
  const actual = request.headers.get('authorization') ?? '';
  if (!/^Bearer [^\s]{16,}$/.test(actual)) return false;
  const presented = actual.slice(7);
  const expected = process.env.CRON_SECRET;
  return Boolean(expected && secretEquals(presented, expected)) || (await legacyTokenValid(presented));
}
