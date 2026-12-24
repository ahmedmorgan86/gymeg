// Selects the auth provider for this deployment. Unset/empty/'firebase' is the
// legitimate legacy configuration (Firebase Auth; current production). The
// fresh Supabase build sets GYMOS_AUTH_BACKEND=supabase explicitly. Any other
// explicit value fails closed instead of silently choosing a provider.
export function authBackend(): 'firebase' | 'supabase' {
  const choice = process.env.GYMOS_AUTH_BACKEND;
  if (choice === undefined || choice === '' || choice === 'firebase') return 'firebase';
  if (choice === 'supabase') return 'supabase';
  throw new Error('GYMOS_AUTH_BACKEND must be "firebase" or "supabase"');
}

// Server-side auth diagnostics. Log the stage, HTTP status and provider error
// code only: never credentials, tokens, email addresses or display names, so a
// production failure is attributable from the logs without exposing PII.
import {sessionCookieOptions as sessionCookieOptionsValue} from './session-cookie.ts';

export function logAuthDiagnostic(stage: string, status: number | null, code: string | null) {
  console.error('[gymeg-auth]', JSON.stringify({ stage, status, code }));
}

// The session cookie's flags and lifetime are decided in one place: lib/session-cookie.ts.
export {SESSION_MAX_AGE_SECONDS} from './session-cookie.ts';
export const sessionCookieOptions = sessionCookieOptionsValue();
