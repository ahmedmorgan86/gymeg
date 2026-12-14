import { getPool } from '../../lib/database.ts';
import { failoverStatus,getMirrorPool,notePrimaryFailure } from '../../lib/failover.ts';
import { withShadow } from '../../lib/shadow-route.ts';
import { firestoreCheckHealth ,isFirestorePersistence} from '../../lib/firestore-db.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Whether the platform-owner alerts on Telegram have what they need to send at
// all. The sender returns false without saying anything when either value is
// missing, so the only way to notice a host that never got them is to publish
// the fact. Booleans only: nothing about the token or the chat leaves the server.
const ownerAlertsConfigured = () =>
  Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

async function health() {
  try {
    if (isFirestorePersistence()) {
      const ready = await firestoreCheckHealth();
      if (!ready) throw Error('Firestore not ready');
      return Response.json({ status: 'ready', provider: 'firebase', ownerAlerts: ownerAlertsConfigured() }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const r = await getPool().query("SELECT to_regclass('gymos.gym_states') IS NOT NULL AS ready");
    if (!r.rows[0]?.ready) throw Error();
    return Response.json({ status: 'ready', provider: 'postgres', ownerAlerts: ownerAlertsConfigured() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('database_health', e);
    notePrimaryFailure(e);
    // The primary is gone. When the mirror is configured and reachable the site is still
    // serving reads, so it is not down: report read-only instead of a 503, and let the
    // status route carry the queue depth.
    try {
      await getMirrorPool().query('SELECT 1');
      const status = await failoverStatus();
      return Response.json({ status: 'ready', provider: 'postgres', database: 'read-only', pendingWrites: status.pending, ownerAlerts: ownerAlertsConfigured() }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {}
    return Response.json({ status: 'unavailable', ownerAlerts: ownerAlertsConfigured() }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

// Read-only, so it is one of the routes shadow traffic may run twice.
export const GET = withShadow(health);
