import 'server-only';
import type {ChatGPTUser} from '../chatgpt-auth';
import {commercialTransaction} from './commercial';
import {normalizeLicense} from './commercial';
import {loginRefusalFrom, type ClosedCode, type License} from './licensing';

/**
 * The licence gate at the sign-in boundary (23 December 2026).
 *
 * Read-only on purpose: it selects the licences of the clubs this account belongs to and asks
 * `loginRefusalFrom` whether any of them is open. Nothing is written, nothing is cached, and the
 * answer is computed from the rows on every attempt - so an activation from the platform owner
 * takes effect on the next sign-in, and an open tab comes back to life on its next request through
 * `context()`, which applies the same rule per request.
 *
 * A database or auth hiccup must not lock the whole platform out of its own product, so the gate
 * fails open and says so in the log: a session created during an outage is still stopped by the
 * per-request check in `context()`, which is the backstop.
 */
export async function loginRefusal(user: ChatGPTUser): Promise<ClosedCode | null> {
  try {
    return await commercialTransaction(user, async (client, platform) => {
      if (platform) return null;
      const memberships = (
        await client.query('SELECT tenant_id FROM gymos.tenant_memberships WHERE user_id=$1 AND NOT revoked ORDER BY tenant_id', [user.userId])
      ).rows as {tenant_id: string}[];
      if (!memberships.length) return null;
      const clubs: {plan_id: string | null; license: License | null}[] = [];
      for (const membership of memberships) {
        await client.query("SELECT set_config('app.tenant',$1,true)", [membership.tenant_id]);
        const row = (await client.query('SELECT * FROM gymos.tenant_licenses WHERE tenant_id=$1', [membership.tenant_id])).rows[0] as License | undefined;
        clubs.push({plan_id: row?.plan_id ?? null, license: row ? normalizeLicense(row) : null});
      }
      return loginRefusalFrom(clubs);
    });
  } catch (error) {
    console.warn('login_licence_gate_unavailable', error instanceof Error ? error.message : 'unknown');
    return null;
  }
}
