import type {WahaConfig, WahaSendResult} from './waha-client.ts';
import {wahaSendText} from './waha-client.ts';

// WAHA's settings come from the environment and nowhere else, and a half-configured host says so
// instead of quietly sending nothing. The bridge switch (WHATSAPP_BRIDGE=waha) is a decision to
// use WAHA; a decision with no URL and no key is a mistake in the deployment, and the failure has
// to be loud at the point of use, not a message that never arrives and a queue that looks busy.
//
// GYMEG_WAHA_URL     the API root, for example https://158.180.52.165.sslip.io. Required.
// GYMEG_WAHA_API_KEY the X-Api-Key WAHA expects. Required.
// WAHA_SESSION       the session name inside WAHA. Optional; WAHA calls its first session "default".
// WAHA_TIMEOUT_MS    optional request timeout, default 15000.
//
// The certificate is Caddy's internal CA, carried by NODE_EXTRA_CA_CERTS inside the container. The
// check stays on: nothing here turns verification off to get past a self-signed chain.

export type WahaConfigResult =
  | {ok: true; config: WahaConfig}
  | {ok: false; missing: string[]; message: string};

const REQUIRED = ['GYMEG_WAHA_URL', 'GYMEG_WAHA_API_KEY'] as const;

export function wahaConfigFromEnv(env: Record<string, string | undefined> = process.env): WahaConfigResult {
  const missing = REQUIRED.filter((key) => !String(env[key] ?? '').trim());
  if (missing.length) {
    return {
      ok: false,
      missing: [...missing],
      message: `WAHA is the active WhatsApp bridge but ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not set. Set ${missing.join(' and ')} on this host, or switch WHATSAPP_BRIDGE back to wppconnect.`,
    };
  }
  const baseUrl = String(env.GYMEG_WAHA_URL).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(baseUrl)) {
    return {ok: false, missing: ['GYMEG_WAHA_URL'], message: `GYMEG_WAHA_URL must start with http:// or https:// (got "${baseUrl}").`};
  }
  const session = String(env.WAHA_SESSION ?? '').trim() || 'default';
  const timeout = Number(env.WAHA_TIMEOUT_MS ?? '');
  return {
    ok: true,
    config: {
      baseUrl,
      session,
      apiKey: String(env.GYMEG_WAHA_API_KEY).trim(),
      timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : undefined,
    },
  };
}

/** What a caller sees when WAHA is misconfigured: a failed send with the reason, never a silent skip. */
export function wahaMisconfigured(result: Extract<WahaConfigResult, {ok: false}>): WahaSendResult {
  return {ok: false, status: 0, retryable: false, error: `waha_not_configured: ${result.message}`};
}

/**
 * The one entry point a sender should use: it resolves the configuration, refuses loudly when it
 * is incomplete, and otherwise sends. Tests drive it with a stub fetch and a fake environment, so
 * no number and no network are involved.
 */
export async function sendWithWaha(
  to: string,
  text: string,
  options: {env?: Record<string, string | undefined>; fetchImpl?: typeof fetch} = {},
): Promise<WahaSendResult> {
  const resolved = wahaConfigFromEnv(options.env ?? process.env);
  if (!resolved.ok) return wahaMisconfigured(resolved);
  return wahaSendText(resolved.config, to, text, options.fetchImpl ?? fetch);
}
