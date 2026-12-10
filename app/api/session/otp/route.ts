/**
 * Phone login: send a code, then verify it.
 *
 * Both steps are server-side so the publishable key never has to be trusted
 * with phone auth in the browser, and both are behind GYMOS_PHONE_OTP.
 * Email and password stay untouched and always available.
 */
import { serverAuth } from '../../../lib/auth';
import { sameOrigin } from '../../../lib/server-workspace';
import { consumeAuthRateLimit } from '../../../lib/auth-rate-limit';
import { normalizeOtpPhone } from '../../../lib/phone-otp';
import { maskPhone } from '../../../lib/phone-otp';
import { publicSendResponse, SEND_REPLY_TOTAL_MS, waitForDeliveryOutcome } from '../../../lib/otp-delivery-log';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const reply = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });

type PhoneAuth = {
  sendPhoneOtp?: (phone: string) => Promise<{ error: unknown }>;
  verifyPhoneOtp?: (input: { phone: string; token: string }) => Promise<{ data: { session: unknown }; error: unknown }>;
};

const SEND_LIMIT = Math.max(1, Number(process.env.GYMOS_PHONE_OTP_SEND_LIMIT || 5) || 5);
const VERIFY_LIMIT = Math.max(1, Number(process.env.GYMOS_PHONE_OTP_VERIFY_LIMIT || 10) || 10);

export async function POST(request: Request) {
  const started = Date.now();
  if (process.env.GYMOS_PHONE_OTP !== '1') return reply({ error: 'notEnabled' }, 503);
  if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({ error: 'invalid' }, 415);

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 2048) return reply({ error: 'invalid' }, 413);

  let body: { action?: unknown; phone?: unknown; token?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply({ error: 'invalid' }, 400);
  }

  const action = body.action === 'send' || body.action === 'verify' ? body.action : null;
  if (!action) return reply({ error: 'invalid' }, 400);

  const phone = normalizeOtpPhone(body.phone);
  if (!phone) return reply({ error: 'invalid_phone' }, 400);

  const auth = (await serverAuth()).auth as unknown as PhoneAuth;
  if (!auth.sendPhoneOtp || !auth.verifyPhoneOtp) return reply({ error: 'notSupported' }, 503);

  if (action === 'send') {
    const limit = await consumeAuthRateLimit('otp:send', request, phone, SEND_LIMIT);
    if (limit.outage) {
      const response = reply({ error: 'connection' }, 503);
      response.headers.set('Retry-After', String(limit.retryAfter));
      return response;
    }
    if (!limit.allowed) {
      const response = reply({ error: 'rate_limit' }, 429);
      response.headers.set('Retry-After', String(limit.retryAfter));
      return response;
    }
    const result = await auth.sendPhoneOtp(phone);
    const error = result.error as { status?: number } | null;
    if (error) {
      const status = error.status === 429 ? 429 : (error.status ?? 0) >= 500 ? 503 : 400;
      const response = reply({ error: status === 429 ? 'rate_limit' : status === 503 ? 'connection' : 'otp_failed' }, status);
      if (status === 429) response.headers.set('Retry-After', '60');
      return response;
    }
    // The provider answers "sent" even when our hook refused the delivery, so
    // ask what the hook actually did before telling anyone a code is coming.
    // One answer for every case: no account, no channel, provider failure, and
    // a delivered code all look the same from outside, and the floor below
    // makes the timing the same too. Anything that varied here would let a
    // stranger ask whether a number is registered with a club.
    const outcome = await waitForDeliveryOutcome(phone, SEND_REPLY_TOTAL_MS - (Date.now() - started));
    const remaining = SEND_REPLY_TOTAL_MS - (Date.now() - started);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    if (outcome && outcome !== 'delivered') {
      console.warn('[gymeg-otp] send not delivered', { phone: maskPhone(phone), reason: outcome });
    }
    return reply(publicSendResponse(outcome), 200);
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!/^\d{4,10}$/.test(token)) return reply({ error: 'invalid_code' }, 400);

  const limit = await consumeAuthRateLimit('otp:verify', request, phone, VERIFY_LIMIT);
  if (limit.outage) {
    const response = reply({ error: 'connection' }, 503);
    response.headers.set('Retry-After', String(limit.retryAfter));
    return response;
  }
  if (!limit.allowed) {
    const response = reply({ error: 'rate_limit' }, 429);
    response.headers.set('Retry-After', String(limit.retryAfter));
    return response;
  }

  const result = await auth.verifyPhoneOtp({ phone, token });
  const error = result.error as { status?: number } | null;
  if (error || !result.data.session) {
    const status = error?.status === 429 ? 429 : (error?.status ?? 0) >= 500 ? 503 : 401;
    const response = reply({ error: status === 429 ? 'rate_limit' : status === 503 ? 'connection' : 'invalid_code' }, status);
    if (status === 429) response.headers.set('Retry-After', '60');
    return response;
  }
  return reply({ ok: true }, 200);
}
