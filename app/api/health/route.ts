import { getPool } from '../../lib/database.ts';
import { withShadow } from '../../lib/shadow-route.ts';
import { firestoreCheckHealth ,isFirestorePersistence} from '../../lib/firestore-db.ts';
import { dbSize } from '../../lib/db-size.ts';
import { readCronRun } from '../../lib/cron-heartbeat.ts';
import { WHATSAPP_OUTBOX_SQL, whatsappHealth, type WhatsappOutboxSummary } from '../../lib/whatsapp-health-summary.ts';
import { recordHealth } from '../../lib/service-incidents.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Whether the platform-owner alerts on Telegram have what they need to send at
// all. The sender returns false without saying anything when either value is
// missing, so the only way to notice a host that never got them is to publish
// the fact. Booleans only: nothing about the token or the chat leaves the server.
const ownerAlertsConfigured = () =>
  Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

// The data backend this host was told to use, published as a name and nothing
// else. Until the variable is required, a host that lost it still serves (the
// old code defaulted to Postgres), so the only way to see that drift before it
// bites is to say which name each running container was given.
const declaredDataBackend = () => {
  const value = process.env.GYMOS_DATA_BACKEND;
  return value === undefined || value === '' ? null : value;
};

// The WhatsApp automation, published so a watchdog can see it stop. Read-only and
// aggregate only: no owner id, phone number or message body, because this route is
// public. Never fatal: an unreadable summary must not turn health red, the same way
// the database size does not.
async function whatsappBlock() {
  const client = await getPool().connect();
  let outbox: WhatsappOutboxSummary | null = null;
  try {
    await client.query('BEGIN');
    // The outbox is FORCE RLS: an aggregate across clubs is only visible to the
    // messaging worker scope, which this transaction sets and drops with it.
    await client.query("SELECT set_config('app.messaging_worker','1',true)");
    outbox = ((await client.query(WHATSAPP_OUTBOX_SQL)).rows[0] as WhatsappOutboxSummary | undefined) ?? null;
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return whatsappHealth(await readCronRun('whatsapp'), outbox);
}

async function health() {
  try {
    if (isFirestorePersistence()) {
      const ready = await firestoreCheckHealth();
      if (!ready) throw Error('Firestore not ready');
      await recordHealth('ok');
      return Response.json({ status: 'ready', provider: 'firebase', dataBackend: declaredDataBackend(), ownerAlerts: ownerAlertsConfigured() }, { headers: { 'Cache-Control': 'no-store' } });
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
    // How far behind the standby mirror is, so the outside monitor can alert on a
    // stalled sync without a second channel. Read from the one row the host push
    // writes; missing table, missing row or a bad value all mean "unknown", never
    // fatal, the same way the size signal is not fatal.
    let mirrorLag: number | null = null;
    try {
      const m = await getPool().query(
        'SELECT floor(extract(epoch FROM (now() - newest_row_at)) / 60)::int AS lag FROM gymos.mirror_push_status WHERE id = 1'
      );
      const lag = m.rows[0]?.lag;
      if (typeof lag === 'number' && Number.isFinite(lag)) mirrorLag = lag;
    } catch (e) {
      console.error('mirror_lag', e);
    }
    let whatsapp: Awaited<ReturnType<typeof whatsappBlock>> | undefined;
    try {
      whatsapp = await whatsappBlock();
    } catch (e) {
      console.error('whatsapp_health', e);
    }
    // The first healthy answer closes whatever the uptime checks opened, so an
    // incident's end is the moment the site came back.
    await recordHealth('ok');
    return Response.json({ status: 'ready', provider: 'postgres', dataBackend: declaredDataBackend(), ownerAlerts: ownerAlertsConfigured(), ...(size ? { database: size } : {}), ...(whatsapp ? { whatsapp } : {}), ...(mirrorLag === null ? {} : { mirror_lag_minutes: mirrorLag }) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('database_health', e);
    await recordHealth('down', e instanceof Error ? e.message : 'unavailable');
    return Response.json({ status: 'unavailable', dataBackend: declaredDataBackend(), ownerAlerts: ownerAlertsConfigured() }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

// Read-only, so it is one of the routes shadow traffic may run twice.
export const GET = withShadow(health);
