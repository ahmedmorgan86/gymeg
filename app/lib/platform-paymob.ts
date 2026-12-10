import 'server-only';
import {authBackend} from './auth-backend';
import {isFirestorePersistence} from './firestore-db';

// Credentials may be installed while the merchant is under review. Enable only
// after approval and verification that checkout and its callback both work.
export function platformPaymobKeys() {
  if (process.env.GYMOS_PLATFORM_PAYMOB_LIVE !== '1' || authBackend() !== 'supabase' || isFirestorePersistence()) return null;
  const secretKey = process.env.PAYMOB_SECRET_KEY?.trim();
  const publicKey = process.env.PAYMOB_PUBLIC_KEY?.trim();
  const integrationId = process.env.PAYMOB_INTEGRATION_ID?.trim();
  if (!secretKey || !publicKey || !integrationId || !/^[1-9]\d*(?:\s*,\s*[1-9]\d*)*$/.test(integrationId)) return null;
  if (!process.env.PAYMENT_INTENT_SECRET?.trim() || !process.env.PAYMOB_HMAC_SECRET?.trim()) return null;
  return {secretKey, publicKey, integrationId};
}
