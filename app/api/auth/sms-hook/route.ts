/**
 * Supabase Send SMS Hook receiver.
 *
 * Supabase generates the login code and calls this endpoint instead of an SMS
 * provider. We verify the standard-webhooks signature, then hand the code to
 * the club's own channel (WhatsApp first, then the club's SMS gateway).
 *
 * The code is never logged. Only a masked phone number is.
 */
import { deliverOtp } from '../../../lib/otp-delivery';
import { hookHeaders, maskPhone, parseOtpHookPayload, verifyHookSignature } from '../../../lib/phone-otp';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const reply = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });

export async function POST(request: Request) {
  if (process.env.GYMOS_PHONE_OTP !== '1') return reply({ error: 'notEnabled' }, 503);

  const raw = await request.text();
  if (raw.length > 8192) return reply({ error: 'limit' }, 413);

  if (!verifyHookSignature(raw, hookHeaders(request.headers), process.env.SEND_SMS_HOOK_SECRET)) {
    return reply({ error: 'signature' }, 401);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({ error: 'invalid' }, 400);
  }

  const payload = parseOtpHookPayload(body);
  if (!payload) return reply({ error: 'invalid' }, 400);

  const result = await deliverOtp(payload);
  if (!result.ok) {
    console.warn('[gymeg-otp] delivery failed', { phone: maskPhone(payload.phone), reason: result.reason });
    return reply({ error: result.reason }, result.reason === 'unknownAccount' ? 400 : 502);
  }

  console.log('[gymeg-otp] delivered', { phone: maskPhone(payload.phone), channel: result.channel });
  return reply({ ok: true, channel: result.channel }, 200);
}
