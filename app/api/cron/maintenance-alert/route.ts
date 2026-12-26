import {cronAuthorized} from '../../../lib/cron-auth';
import {reply} from '../../../lib/server-workspace';
import {maintenanceState,resetMaintenanceCache} from '../../../lib/maintenance-mode';
import {getPool} from '../../../lib/database';
import {notifyOwnerTelegramText} from '../../../lib/owner-telegram';

export const dynamic = 'force-dynamic';

// A maintenance window that nobody remembers is the one that stays on all night. Six hours after it
// started, the owner is told on Telegram, and reminded every two hours after that. Nothing switches
// itself off: a timer that decides the site is fine again would be a second thing that can be wrong.
const FIRST_ALERT_MS = 6 * 60 * 60 * 1000;
const REPEAT_MS = 2 * 60 * 60 * 1000;

export async function GET(request: Request) {
  if (!(await cronAuthorized(request))) return reply({error: 'unauthorized'}, 401);
  resetMaintenanceCache();
  const state = await maintenanceState(0);
  if (!state.on) return reply({maintenance: false, alert: false}, 200);
  const started = state.since ? Date.parse(state.since) : NaN;
  if (!Number.isFinite(started)) return reply({maintenance: true, alert: false, reason: 'no since'}, 200);
  const now = Date.now();
  const hours = Math.round((now - started) / 3_600_000);
  if (now - started < FIRST_ALERT_MS) return reply({maintenance: true, alert: false, hours}, 200);
  let pool;
  try {
    pool = getPool();
    const row = (await pool.query('SELECT payload FROM gymos.platform_settings WHERE id=1')).rows[0] as
      | {payload?: Record<string, unknown>}
      | undefined;
    const payload = row?.payload ?? {};
    const flag = (payload.maintenance ?? {}) as {lastAlertAt?: string};
    const last = typeof flag.lastAlertAt === 'string' ? Date.parse(flag.lastAlertAt) : NaN;
    if (Number.isFinite(last) && now - last < REPEAT_MS) {
      return reply({maintenance: true, alert: false, throttled: true, hours}, 200);
    }
    // The owner reads the clock time first, the count second: «شغال من ٧:٤٠م (٦ ساعات)».
    const clock = new Intl.DateTimeFormat('ar-EG', {timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit'}).format(new Date(started));
    const sent = await notifyOwnerTelegramText(
      `وضع الصيانة شغال من ${clock} (${hours} ساعة)، والموقع مقفول للزوار. اقفله من إعدادات اللوحة لما تخلص.`
    );
    await pool.query('UPDATE gymos.platform_settings SET payload=$1, revision=revision+1 WHERE id=1', [
      {...payload, maintenance: {...flag, lastAlertAt: new Date(now).toISOString()}},
    ]);
    return reply({maintenance: true, alert: true, sent, hours}, 200);
  } catch {
    // A failed reminder is not a reason to answer with an error the scheduler retries into a storm.
    return reply({maintenance: true, alert: false, error: 'unavailable'}, 200);
  }
}
