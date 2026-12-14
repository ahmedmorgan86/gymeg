import { getPool } from '../../lib/database.ts';
import { withShadow } from '../../lib/shadow-route.ts';
import { firestoreCheckHealth ,isFirestorePersistence} from '../../lib/firestore-db.ts';
import { dbSize } from '../../lib/db-size.ts';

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
    // Size is reported, never fatal: a full database is still a serving database,
    // and a health route that turns red for it would take the site down first.
    let size: ReturnType<typeof dbSize> | undefined;
    try {
      const s = await getPool().query('SELECT pg_database_size(current_database()) AS bytes');
      size = dbSize(Number(s.rows[0]?.bytes));
    } catch (e) {
      console.error('database_size', e);
    }
    return Response.json({ status: 'ready', provider: 'postgres', ownerAlerts: ownerAlertsConfigured(), ...(size ? { database: size } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('database_health', e);
    return Response.json({ status: 'unavailable', ownerAlerts: ownerAlertsConfigured() }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

// Read-only, so it is one of the routes shadow traffic may run twice.
export const GET = withShadow(health);
