import { reply } from '../../../../lib/server-workspace';
import { signWorkerPayload, verifyWorkerRequest } from '../../../../lib/wppconnect';

/**
 * Internal relay: the app's own origin tells the Always-On worker there is work.
 *
 * The worker publishes `/wake` on its own host, and that port is deliberately not open to the
 * internet. The app is the only thing that ever needs to reach it, so this route is the one door:
 * a signed POST from the app, forwarded over the private network to the worker's `/wake`, signed
 * again with the same secret.
 *
 * It carries nothing: no message, no recipient, no phone number. The worker answers by pulling its
 * own queue. A missed relay only means the work waits for the next poll, which is why every
 * failure here is a log line and never an error the caller has to handle.
 *
 * Where the worker is: `GYMEG_WORKER_INTERNAL_URL`, default `http://127.0.0.1:3100`. That default
 * is right when the app and the worker share a host; when they do not, it is the worker's private
 * address on the same private network, never a public one.
 */
export const WORKER_INTERNAL_DEFAULT = 'http://127.0.0.1:3100';

/** One warning per process, for the same reason the caller's warning exists. */
let relayWarningLogged = false;
function warnRelayOnce(message: string): void {
  if (relayWarningLogged) return;
  relayWarningLogged = true;
  console.warn(`[whatsapp-wake] relay: ${message}`);
}

/** Test seam: forget that a relay warning was already logged. */
export function __resetRelayWarning(): void {
  relayWarningLogged = false;
}

export function workerInternalUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.GYMEG_WORKER_INTERNAL_URL?.trim() || WORKER_INTERNAL_DEFAULT).replace(/\/+$/, '');
}

export async function POST(request: Request) {
  const raw = await request.text();
  // The same HMAC the worker itself checks: only something holding the shared secret can ask for
  // a wake, so the relay cannot be used by anyone else to make the worker poll.
  if (!verifyWorkerRequest(request, raw)) {
    return reply({ error: 'forbidden' }, 403);
  }

  const secret = process.env.GYMEG_WPP_WORKER_SECRET;
  if (!secret) {
    warnRelayOnce('GYMEG_WPP_WORKER_SECRET is missing, so the wake cannot be forwarded.');
    return reply({ ok: false, forwarded: false, reason: 'no_secret' }, 503);
  }

  const target = `${workerInternalUrl()}/wake`;
  const ts = String(Date.now());
  const body = JSON.stringify({ reason: 'relay' });
  try {
    const response = await fetch(target, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-gymeg-worker-timestamp': ts,
        'x-gymeg-worker-signature': signWorkerPayload(ts, body, secret),
      },
      body,
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      warnRelayOnce(`${target} answered ${response.status}; replies will wait for the next poll.`);
      return reply({ ok: false, forwarded: false, reason: `status_${response.status}` }, 502);
    }
    return reply({ ok: true, forwarded: true }, 202);
  } catch (error) {
    warnRelayOnce(`${target} was not reachable (${error instanceof Error ? error.message : String(error)}); replies will wait for the next poll.`);
    return reply({ ok: false, forwarded: false, reason: 'unreachable' }, 502);
  }
}
