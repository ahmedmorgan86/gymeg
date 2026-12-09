import {reply,sameOrigin} from '../../../lib/server-workspace';
import {verifiedUser} from '../../../lib/verified-user';
import {serverAuth} from '../../../lib/auth';

// The account photo is one small data URL in auth metadata. The browser resizes to
// 128px before upload, and the size is checked here too: the client's cap is a
// courtesy, not the rule.
const MAX_BYTES = 32 * 1024;
const IMAGE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

async function account() {
  const { auth } = await serverAuth();
  const { data } = await auth.getUser();
  return data.user ? auth : null;
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({ error: 'invalid' }, 415);
    const auth = await account();
    if (!auth) return reply({ error: 'forbidden' }, 403);
    const raw = await request.text();
    if (raw.length > 64 * 1024) return reply({ error: 'tooLarge' }, 413);
    const body = JSON.parse(raw) as { dataUrl?: unknown };
    const match = typeof body?.dataUrl === 'string' ? IMAGE.exec(body.dataUrl) : null;
    if (!match) return reply({ error: 'invalidImage' }, 400);
    if (Buffer.from(match[2], 'base64').length > MAX_BYTES) return reply({ error: 'tooLarge' }, 413);
    const result = await auth.updateAvatar(body.dataUrl as string);
    if (result.error) return reply({ error: 'unavailable' }, result.error.status ?? 503);
    return reply({ ok: true });
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}

export async function DELETE(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
    const auth = await account();
    if (!auth) return reply({ error: 'forbidden' }, 403);
    const result = await auth.updateAvatar(null);
    if (result.error) return reply({ error: 'unavailable' }, result.error.status ?? 503);
    return reply({ ok: true });
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}

export async function GET() {
  try {
    // A read carries no Origin header, and sameOrigin() treats a missing Origin as foreign,
    // so guarding this GET rejected every same-origin request: the console asked for the
    // account photo and got 403, then painted the initial. Reads need no CSRF guard here;
    // the session check below is what protects the data.
    const { auth } = await serverAuth();
    const user = await verifiedUser(auth);
    if (!user) return reply({ error: 'forbidden' }, 403);
    return reply({ photo: user.avatarUrl, uploaded: user.uploadedAvatar });
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}
