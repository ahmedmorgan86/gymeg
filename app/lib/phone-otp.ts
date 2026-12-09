/**
 * Phone OTP helpers: number normalisation, the Supabase Send SMS Hook
 * signature check, and log masking.
 *
 * The hook is the only place a login code exists in our process, so nothing
 * here may log the code or the full number.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Egypt-first normalisation to E.164. Returns null when the number is not usable. */
export function normalizeOtpPhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let value = input.trim().replace(/[\s\-().]/g, '');
  if (!value) return null;
  if (value.startsWith('00')) value = '+' + value.slice(2);
  if (/^01\d{9}$/.test(value)) return '+20' + value.slice(1); // 01012345678
  if (/^1\d{9}$/.test(value)) return '+20' + value; // 1012345678
  if (/^20\d{10}$/.test(value)) return '+' + value; // 201012345678
  if (/^\+20\d{10}$/.test(value)) return value;
  if (/^\+[1-9]\d{7,14}$/.test(value)) return value;
  return null;
}

/** 0101•••5678 style mask for logs and diagnostics. */
export function maskPhone(phone: string): string {
  if (phone.length <= 6) return '•••';
  return phone.slice(0, 4) + '•••' + phone.slice(-3);
}

export type HookHeaders = {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
};

/** Supabase sends standard-webhooks headers; read them case-insensitively. */
export function hookHeaders(headers: Headers): HookHeaders {
  return {
    id: headers.get('webhook-id'),
    timestamp: headers.get('webhook-timestamp'),
    signature: headers.get('webhook-signature'),
  };
}

/**
 * Verify a standard-webhooks signature. The secret arrives as
 * "v1,whsec_<base64>"; the signature is base64(HMAC-SHA256(secret, id.timestamp.body)).
 * `webhook-signature` may carry several space-separated versions.
 */
export function verifyHookSignature(
  raw: string,
  headers: HookHeaders,
  secret: string | undefined,
  toleranceSeconds = 300,
  nowMs = Date.now()
): boolean {
  if (!secret || !headers.id || !headers.timestamp || !headers.signature) return false;
  const stamp = Number(headers.timestamp);
  if (!Number.isFinite(stamp)) return false;
  if (Math.abs(nowMs / 1000 - stamp) > toleranceSeconds) return false;
  const key = Buffer.from(secret.replace(/^v1,whsec_/, ''), 'base64');
  if (!key.length) return false;
  const expected = createHmac('sha256', key).update(`${headers.id}.${headers.timestamp}.${raw}`).digest('base64');
  const expectedBuffer = Buffer.from(expected);
  return headers.signature
    .split(' ')
    .map((part) => part.trim().replace(/^v1,/, ''))
    .filter(Boolean)
    .some((candidate) => {
      const buffer = Buffer.from(candidate);
      return buffer.length === expectedBuffer.length && timingSafeEqual(buffer, expectedBuffer);
    });
}

export type OtpHookPayload = { userId: string; phone: string; code: string };

/** Pull the user id, phone and code out of a hook payload. Returns null when anything is missing. */
export function parseOtpHookPayload(body: unknown): OtpHookPayload | null {
  const user = (body as { user?: { id?: unknown; phone?: unknown } })?.user;
  const sms = (body as { sms?: { otp?: unknown } })?.sms;
  const userId = typeof user?.id === 'string' ? user.id : null;
  const phone = normalizeOtpPhone(user?.phone);
  const code = typeof sms?.otp === 'string' && /^\d{4,10}$/.test(sms.otp) ? sms.otp : null;
  if (!userId || !phone || !code) return null;
  return { userId, phone, code };
}

/** The message the user receives. Short, no links, and never says who asked. */
export function otpMessage(code: string, lang: 'ar' | 'en' = 'ar'): string {
  return lang === 'ar'
    ? `كود الدخول إلى GymEG: ${code}\nصالح لمدة 10 دقائق. لا تشاركه مع أي حد.`
    : `Your GymEG login code: ${code}\nValid for 10 minutes. Do not share it.`;
}
