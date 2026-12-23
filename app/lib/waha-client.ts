// WAHA (WhatsApp HTTP API) as a bridge the app can talk to. Small on purpose: one send, one
// retry rule, and one parser for the events WAHA posts back. Everything here takes its fetch as
// a parameter so the tests drive it with a stub and no number is ever involved.
//
// The shapes follow WAHA's own HTTP surface: POST /api/sendText with {session, chatId, text},
// and webhook events carrying {event, session, payload}. A status code decides the retry: 5xx and
// 429 are the server asking again later, any other 4xx is the request itself being wrong and
// retrying it only repeats the mistake.

export type WahaConfig = {baseUrl: string; session: string; apiKey?: string | null; timeoutMs?: number};

export type WahaSendResult = {ok: boolean; status: number; id?: string; retryable: boolean; error?: string};

export type WahaEvent =
  | {kind: 'message'; id: string; from: string; text: string; fromMe: boolean; session: string}
  | {kind: 'ack'; id: string; status: string; session: string}
  | {kind: 'other'; event: string};

/**
 * WAHA wants the chat id in its own form; a bare number is not enough. The number also has to be
 * international: the club reads and stores an Egyptian mobile as 01xxxxxxxxx, and sending that
 * with @c.us addresses a number that does not exist. The same rule the pairing path already uses
 * (normalizePairingPhone) applies here: 00 is dropped, a local 01xxxxxxxxx becomes 201xxxxxxxxx.
 */
export function wahaChatId(to: string): string {
  let digits = String(to).replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (/^01\d{9}$/.test(digits)) digits = '20' + digits.slice(1);
  return digits ? `${digits}@c.us` : '';
}

function retryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export async function wahaSendText(
  config: WahaConfig,
  to: string,
  text: string,
  fetchImpl: typeof fetch = fetch,
): Promise<WahaSendResult> {
  const chatId = wahaChatId(to);
  if (!chatId) return {ok: false, status: 0, retryable: false, error: 'bad_number'};
  if (!text) return {ok: false, status: 0, retryable: false, error: 'empty_text'};
  const url = config.baseUrl.replace(/\/+$/, '') + '/api/sendText';
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? {'X-Api-Key': config.apiKey} : {}),
      },
      body: JSON.stringify({session: config.session, chatId, text}),
      signal: AbortSignal.timeout(config.timeoutMs ?? 15000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        retryable: retryableStatus(response.status),
        error: String((body as {message?: unknown}).message ?? `http_${response.status}`).slice(0, 120),
      };
    }
    const id = typeof body.id === 'string' ? body.id : typeof (body as {_data?: {id?: {id?: unknown}}})._data?.id?.id === 'string'
      ? String((body as {_data: {id: {id: string}}})._data.id.id)
      : undefined;
    return {ok: true, status: response.status, id, retryable: false};
  } catch (error) {
    // A timeout or a refused connection is the network asking again later, never a bad number.
    return {ok: false, status: 0, retryable: true, error: String((error as Error)?.name ?? 'network').slice(0, 60)};
  }
}

/** One retry, and only when the failure was the kind a retry can fix. */
export async function wahaSendTextWithRetry(
  config: WahaConfig,
  to: string,
  text: string,
  options: {attempts?: number; waitMs?: number; fetchImpl?: typeof fetch} = {},
): Promise<WahaSendResult> {
  const attempts = Math.max(1, Math.min(3, options.attempts ?? 2));
  const wait = options.waitMs ?? 1500;
  let last: WahaSendResult = {ok: false, status: 0, retryable: false, error: 'not_attempted'};
  for (let i = 0; i < attempts; i += 1) {
    last = await wahaSendText(config, to, text, options.fetchImpl ?? fetch);
    if (last.ok || !last.retryable) return last;
    if (i + 1 < attempts && wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  }
  return last;
}

export function parseWahaEvent(payload: unknown): WahaEvent {
  const event = String((payload as {event?: unknown})?.event ?? '');
  const session = String((payload as {session?: unknown})?.session ?? '');
  const body = (payload as {payload?: Record<string, unknown>})?.payload ?? {};
  if (event === 'message' || event === 'message.any') {
    const id = String((body as {id?: unknown}).id ?? '');
    const from = String((body as {from?: unknown}).from ?? '');
    const text = String((body as {body?: unknown}).body ?? '');
    const fromMe = (body as {fromMe?: unknown}).fromMe === true;
    return {kind: 'message', id, from, text, fromMe, session};
  }
  if (event === 'message.ack' || event === 'ack') {
    return {kind: 'ack', id: String((body as {id?: unknown}).id ?? ''), status: String((body as {ackName?: unknown}).ackName ?? (body as {ack?: unknown}).ack ?? ''), session};
  }
  return {kind: 'other', event};
}
