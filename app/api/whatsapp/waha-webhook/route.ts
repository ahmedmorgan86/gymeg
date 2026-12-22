import {timingSafeEqual} from 'node:crypto';
import {POST as wppWebhook} from '../wpp-webhook/route';
import {signWorkerPayload} from '../../../../lib/wppconnect';
import {wahaToWppInbound} from '../../../../lib/waha-inbound';
import {reply} from '../../../../lib/server-workspace';

/**
 * WAHA inbound webhook.
 *
 * WAHA is the bridge behind `WHATSAPP_BRIDGE`; its events are shaped differently from the WPP
 * worker's, so this route does two things and nothing else: it authenticates the call, and it
 * hands an inbound message to the one intake the app already has, with the bridge named on the
 * request so the stored rows say `waha` rather than the provider that happened to be first.
 *
 * Authenticating with the worker's own secret keeps one secret and one verification path. The
 * box configures WAHA's webhook headers to carry it (`WHATSAPP_HOOK_CUSTOM_HEADERS`), so the
 * request arrives with the same shared secret the worker sends, and nothing about WAHA's own
 * API key reaches the app.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 524288) return reply({error: 'limit'}, 413);

  const secret = process.env.GYMEG_WPP_WORKER_SECRET;
  const given = request.headers.get('x-gymeg-waha-secret') ?? '';
  if (!secret || given.length !== secret.length) return reply({error: 'forbidden'}, 403);
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(secret, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return reply({error: 'forbidden'}, 403);

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return reply({error: 'invalid'}, 400);
  }

  const inbound = wahaToWppInbound(payload);
  if (!inbound) return reply({ok: true, ignored: true});

  // The same intake, entered the same way the worker enters it: a signed request naming its
  // bridge. Nothing is forwarded over the network - the handler is called in-process, so an
  // inbound message still costs one transaction and no extra hop.
  const body = JSON.stringify(inbound);
  const timestamp = String(Date.now());
  return wppWebhook(
    new Request(request.url, {
      method: 'POST',
      body,
      headers: {
        'content-type': 'application/json',
        'x-gymeg-worker-timestamp': timestamp,
        'x-gymeg-worker-signature': signWorkerPayload(timestamp, body, secret),
        'x-whatsapp-bridge': 'waha',
      },
    })
  );
}
