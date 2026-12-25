import { getPool } from '../../lib/database.ts';
import { withShadow } from '../../lib/shadow-route.ts';
import { firestoreCheckHealth ,isFirestorePersistence} from '../../lib/firestore-db.ts';
import { dbSize } from '../../lib/db-size.ts';
import { readDiskSpace } from '../../lib/disk-space.ts';
import { readCronRun } from '../../lib/cron-heartbeat.ts';
import {
  WHATSAPP_OUTBOX_SQL,
  WHATSAPP_PULL_SQL,
  whatsappHealth,
  type WhatsappOutboxSummary,
  type WhatsappPullProbe,
} from '../../lib/whatsapp-health-summary.ts';
import { recordHealth } from '../../lib/service-incidents.ts';
import { rateLimitKeyMode } from '../../lib/request-origin.ts';
import { deployHealthTick } from '../../lib/deploy-health.ts';
import { cronAuthorized } from '../../lib/cron-auth.ts';
import { servedBuild } from '../../lib/served-build.ts';
import appPackage from '../../../package.json';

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
  let pull: WhatsappPullProbe | null = null;
  try {
    await client.query('BEGIN');
    // The outbox is FORCE RLS: an aggregate across clubs is only visible to the
    // messaging worker scope, which this transaction sets and drops with it.
    await client.query("SELECT set_config('app.messaging_worker','1',true)");
    outbox = ((await client.query(WHATSAPP_OUTBOX_SQL)).rows[0] as WhatsappOutboxSummary | undefined) ?? null;
    await client.query('COMMIT');
    // After the commit, and in its own catch: the probe table arrives with its own migration, and
    // until that is applied the query fails with 42P01. The block then says "unknown" instead of
    // taking down the health route that clubs and the watchdog both depend on.
    pull = await client
      .query(WHATSAPP_PULL_SQL)
      .then((result) => (result.rows[0] as WhatsappPullProbe | undefined) ?? null)
      .catch(() => null);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return whatsappHealth(await readCronRun('whatsapp'), outbox, pull);
}

// What the public answer says, and nothing else. The guard, the post-deploy check, the standby
// gate and the uptime monitor all call this route every few minutes without a token, so it keeps
// answering with the two things they read: `status`, and the build they are looking at. Sizes, disk,
// mirror lag and the WhatsApp counters are operations data, and they are served only to a caller
// holding the deployment secret (Authorization: Bearer $CRON_SECRET).
const publicHealth = (ready: boolean) => ({ status: ready ? 'ready' : 'unavailable', ok: ready, version: appPackage.version, build: servedBuild() });

async function health(request: Request) {
  // Fire and forget: the site that would be stale is the site that reports it. Throttled to one
  // check every ten minutes, and it never turns a healthy site red.
  void deployHealthTick();
  const detailed = await cronAuthorized(request);
  try {
    if (isFirestorePersistence()) {
      const ready = await firestoreCheckHealth();
      if (!ready) throw Error('Firestore not ready');
      await recordHealth('ok');
      if (!detailed) return Response.json(publicHealth(true), { headers: { 'Cache-Control': 'no-store' } });
      return Response.json({ status: 'ready', provider: 'firebase', dataBackend: declaredDataBackend(), ownerAlerts: ownerAlertsConfigured(), rate_limit_key: rateLimitKeyMode() }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const r = await getPool().query("SELECT to_regclass('gymos.gym_states') IS NOT NULL AS ready");
    if (!r.rows[0]?.ready) throw Error();
    // The first healthy answer closes whatever the uptime checks opened, so an incident's end is the
    // moment the site came back. Recorded for every caller, token or not.
    await recordHealth('ok');
    // Everything below is operations detail - database size, disk, mirror lag, WhatsApp counters -
    // and only a caller holding the deployment secret gets it.
    if (!detailed) return Response.json(publicHealth(true), { headers: { 'Cache-Control': 'no-store' } });
    // Size is reported, never fatal: a full database is still a serving database,
    // and a health route that turns red for it would take the site down first.
    let size: ReturnType<typeof dbSize> | undefined;
    try {
      const s = await getPool().query('SELECT pg_database_size(current_database()) AS bytes');
      size = dbSize(Number(s.rows[0]?.bytes));
    } catch (e) {
      console.error('database_size', e);
    }
    // Two different questions, published separately because they answer different
    // things and only one of them is an alarm:
    //   mirror_push_age_minutes        - how long since the last successful push. This
    //                                    is the sync itself; it stays small while the
    //                                    timer runs and grows only when the push stops,
    //                                    so this is the one the monitor alerts on.
    //   mirror_newest_row_age_minutes  - how old the newest row in the mirror is. On a
    //                                    quiet night with nothing written this climbs on
    //                                    its own even though the mirror is exact, so it
    //                                    is published for information and must never
    //                                    raise an alert.
    // Missing table, missing row or a bad value all mean "unknown", never fatal, the
    // same way the size signal is not fatal.
    // The seven-table incremental pusher is deliberately stopped (2026-12-19, after a
    // performance incident). While it is off, its age grows forever and says nothing
    // about the standby, so publishing it invites a monitor to page on a job that was
    // turned off on purpose. MIRROR_PUSH_ENABLED=false therefore publishes
    // mirror_fast_push_enabled:false and omits both ages; the uptime workflow treats a
    // missing age as unknown, never as an outage. Flip it to true when the timer is
    // re-armed. Freshness of the standby is measured from the 6-hourly full copy.
    const mirrorPushEnabled = (process.env.MIRROR_PUSH_ENABLED ?? 'false') !== 'false';
    let mirrorPushAge: number | null = null;
    let mirrorNewestAge: number | null = null;
    if (mirrorPushEnabled) {
      try {
        const m = await getPool().query(
          `SELECT floor(extract(epoch FROM (now() - pushed_at)) / 60)::int AS push_age,
                  CASE WHEN newest_row_at IS NULL THEN NULL
                       ELSE floor(extract(epoch FROM (now() - newest_row_at)) / 60)::int END AS newest_age
             FROM gymos.mirror_push_status WHERE id = 1`
        );
        const pushAge = m.rows[0]?.push_age;
        const newestAge = m.rows[0]?.newest_age;
        if (typeof pushAge === 'number' && Number.isFinite(pushAge)) mirrorPushAge = pushAge;
        if (typeof newestAge === 'number' && Number.isFinite(newestAge)) mirrorNewestAge = newestAge;
      } catch (e) {
        console.error('mirror_lag', e);
      }
    }
    // How old the last successful FULL copy is, which is the number that says whether the
    // standby is current. The six-hourly copy upserts one row into gymos.mirror_copy_status
    // after it finishes; before that table exists, or if the row is missing, the age is
    // unknown and published as null. A null is never an outage, and a failure to read it
    // never fails the endpoint.
    let mirrorCopyAge: number | null = null;
    try {
      const c = await getPool().query(
        `SELECT floor(extract(epoch FROM (now() - finished_at)) / 60)::int AS copy_age
           FROM gymos.mirror_copy_status WHERE id = 1`
      );
      const copyAge = c.rows[0]?.copy_age;
      if (typeof copyAge === 'number' && Number.isFinite(copyAge)) mirrorCopyAge = copyAge;
    } catch (e) {
      console.error('mirror_copy_age', e);
    }
    // What actually stops this database is the disk filling up, so the disk is the
    // number that warns. Unreadable is "unknown", never fatal, the same way the size is.
    let disk: Awaited<ReturnType<typeof readDiskSpace>> = null;
    try {
      disk = await readDiskSpace();
    } catch (e) {
      console.error('disk_space', e);
    }
    let whatsapp: Awaited<ReturnType<typeof whatsappBlock>> | undefined;
    try {
      whatsapp = await whatsappBlock();
    } catch (e) {
      console.error('whatsapp_health', e);
    }
    return Response.json({ status: 'ready', provider: 'postgres', dataBackend: declaredDataBackend(), ownerAlerts: ownerAlertsConfigured(), rate_limit_key: rateLimitKeyMode(), mirror_fast_push_enabled: mirrorPushEnabled, mirror_copy_age_minutes: mirrorCopyAge, ...(size ? { database: size } : {}), ...(disk ? { disk } : {}), ...(whatsapp ? { whatsapp } : {}), ...(mirrorPushAge === null ? {} : { mirror_push_age_minutes: mirrorPushAge }), ...(mirrorNewestAge === null ? {} : { mirror_newest_row_age_minutes: mirrorNewestAge }) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('database_health', e);
    await recordHealth('down', e instanceof Error ? e.message : 'unavailable');
    if (!detailed) return Response.json(publicHealth(false), { status: 503, headers: { 'Cache-Control': 'no-store' } });
    return Response.json({ status: 'unavailable', dataBackend: declaredDataBackend(), ownerAlerts: ownerAlertsConfigured(), rate_limit_key: rateLimitKeyMode() }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

// Read-only, so it is one of the routes shadow traffic may run twice.
export const GET = withShadow(health);
