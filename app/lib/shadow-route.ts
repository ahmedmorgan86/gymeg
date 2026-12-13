import { after } from 'next/server';
import {
  MAX_BODY_BYTES,
  allowShadowRequest,
  compareWithCandidate,
  nextSampleKey,
  recordShadow,
  sampled,
  shadowSettings,
  shadowable,
} from './shadow.ts';

type Handler = (request: Request) => Promise<Response> | Response;

// Wrap a read-only route so a sampled copy of the same call also runs on the
// candidate host and the two answers are compared after the user's answer is out.
// With SHADOW_ENABLED unset this returns the handler untouched.
export function withShadow(handler: Handler): Handler {
  return async function shadowed(request: Request): Promise<Response> {
    const response = await handler(request);
    try {
      const settings = shadowSettings();
      if (!settings.enabled) return response;
      const url = new URL(request.url);
      const hasCredentials = Boolean(request.headers.get('cookie') || request.headers.get('authorization'));
      if (!shadowable(settings, { method: request.method, pathname: url.pathname, hasCredentials })) return response;
      if (!allowShadowRequest(Date.now(), settings.maxPerMinute)) return response;
      if (!sampled(nextSampleKey(url.pathname), settings.rate)) return response;
      if (Number(response.headers.get('content-length') ?? '0') > MAX_BODY_BYTES) return response;

      const copy = response.clone();
      const { status } = response;
      const contentType = response.headers.get('content-type') ?? '';
      after(async () => {
        try {
          const body = await copy.text();
          recordShadow(
            url.pathname,
            await compareWithCandidate({
              origin: settings.origin,
              pathname: url.pathname,
              search: url.search,
              status,
              body,
              contentType,
              timeoutMs: settings.timeoutMs,
            }),
          );
        } catch (error) {
          recordShadow(url.pathname, {
            match: false,
            diffs: [],
            error: error instanceof Error ? error.message : String(error),
            ms: 0,
          });
        }
      });
    } catch {
      // Fail-open: the live answer already exists and nothing about the shadow may
      // change it.
    }
    return response;
  };
}
