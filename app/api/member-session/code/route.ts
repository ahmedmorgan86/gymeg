import {createHash,randomInt} from 'node:crypto';
import {getPool,withScope} from '../../../lib/database';
import {readSpaceSlice,reply,sameOrigin,requestClientIp} from '../../../lib/server-workspace';
import {memberCodeHash} from '../../../lib/member-code';
import {normalizeMemberPhone} from '../../../lib/member-phone';
import {otpMessage} from '../../../lib/phone-otp';
import {wakeWppWorker} from '../../../lib/wppconnect';
import {resolveSmsConnection} from '../../../lib/sms-settings-store';
import {submitSms} from '../../../lib/sms-provider';
import {licenseState,type License} from '../../../lib/licensing';
import {normalizeLicense} from '../../../lib/commercial';
import {isFirestorePersistence} from '../../../lib/firestore-db';
import {memberCodeDeliveryAnswer} from '../../../lib/member-code-channel';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

/**
 * Member sign-in, step one: send a code to a member's phone on the club's own
 * WhatsApp line (or its SMS gateway when the line is not connected).
 *
 * The code alone opens the member session; no PIN is involved. The PIN door
 * stays where it is, so a club whose line dies is not locked out.
 *
 * Every answer here is a fact the person can act on: an unknown number says so
 * plainly, a club with no line says so plainly, and a queued code says the code
 * was queued. Nothing claims a code arrived.
 */

const CODE_TTL = '10 minutes';
const RESEND_FLOOR = '60 seconds';
const PHONE_LIMIT = 5; // codes per number per 15 minutes
const IP_LIMIT = 20; // codes per IP per 15 minutes

type Account = { owner_id: string; member_id: string; branch: string; version: number };
type Candidate = Account & { key: string; clubName: string; branchName: string };

async function consumeBucket(client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }, bucket: string, limit: number) {
  await client.query("SELECT set_config('app.member_attempt',$1,true)", [bucket]);
  const rows = (await client.query(
    `INSERT INTO gymos.member_code_attempts(bucket) VALUES($1)
     ON CONFLICT(bucket) DO UPDATE SET
       attempts=CASE WHEN member_code_attempts.started_at<now()-interval '15 minutes' THEN 1 ELSE member_code_attempts.attempts+1 END,
       started_at=CASE WHEN member_code_attempts.started_at<now()-interval '15 minutes' THEN now() ELSE member_code_attempts.started_at END
     RETURNING attempts`,
    [bucket]
  )).rows as { attempts: number }[];
  return Number(rows[0]?.attempts ?? 1) <= limit;
}

function newCode(): string {
  // Six digits, never the shared legacy values that were issued as PINs before.
  const banned = new Set(['000000', '111111', '123456', '654321']);
  let code = '';
  do code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  while (banned.has(code));
  return code;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({ error: 'invalid' }, 415);

  let body: { phone?: unknown; account?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 2048) return reply({ error: 'invalid' }, 413);
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply({ error: 'invalid' }, 400);
  }

  const phone = normalizeMemberPhone(body.phone);
  if (!phone) return reply({ error: 'invalidPhone' }, 400);
  if (body.account !== undefined && (typeof body.account !== 'string' || body.account.length > 600)) {
    return reply({ error: 'invalid' }, 400);
  }
  const selected = typeof body.account === 'string' ? body.account.trim() : '';

  if (isFirestorePersistence()) return reply({ error: 'unavailable' }, 503);

  const phoneHash = memberCodeHash(phone);
  const ip = requestClientIp(request);

  try {
    const client = await getPool().connect();
    try {
      // set_config(..., true) is transaction-local: outside a transaction the RLS
      // setting is gone by the time the INSERT runs and every send fails.
      await client.query('BEGIN');
      if (!(await consumeBucket(client, memberCodeHash('member-code-ip:' + ip), IP_LIMIT))) {
        const r = reply({ error: 'rateLimit' }, 429);
        r.headers.set('Retry-After', '900');
        return r;
      }
      if (!(await consumeBucket(client, memberCodeHash('member-code-phone:' + phoneHash), PHONE_LIMIT))) {
        const r = reply({ error: 'rateLimit' }, 429);
        r.headers.set('Retry-After', '900');
        return r;
      }
      await client.query('COMMIT');
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* connection already gone */ }
      throw error;
    } finally {
      client.release();
    }

    // Which memberships sit behind this number. No PIN is involved: this only
    // decides where a code may go.
    // SECURITY DEFINER projection: it reads the phone index that RLS keeps shut
    // to the app role, and returns only memberships, never a hash or a PIN.
    const accounts = (await getPool().query('SELECT owner_id,member_id,branch,version FROM gymos.member_phone_accounts($1)', [phoneHash])).rows as Account[];

    if (!accounts.length) return reply({ error: 'noMember' }, 404);

    // Filter to memberships that are still real: the record exists, it carries
    // this phone, it is not demo or archived, and the club can still write.
    const valid: Candidate[] = [];
    let branchesOf: { id: string }[] = [];
    for (const account of accounts.slice(0, 20)) {
      const key = account.owner_id + '|' + account.member_id;
      if (selected && key !== selected) continue;
      const { state } = await readSpaceSlice(account.owner_id, { collections: ['members'], ids: [account.member_id], branches: [account.branch] });
      const record = state.members.find((m) => m.id === account.member_id && m.branch === account.branch && !m.demo && !m.archived && normalizeMemberPhone(m.phone) === phone);
      if (!record) continue;
      branchesOf = state.branches;
      const licence = await withScope(account.owner_id, async (c) =>
        (await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1', [account.owner_id])).rows[0] as License | undefined
      );
      if (licence && !licenseState(normalizeLicense(licence)).writable) continue;
      valid.push({
        ...account,
        key,
        clubName: state.settings.name,
        branchName: state.branches.find((b) => b.id === account.branch)?.name ?? account.branch,
      });
    }

    if (!valid.length) return reply({ error: 'noMember' }, 404);

    if (!selected && valid.length > 1) {
      const perClub = new Map<string, number>();
      for (const a of valid) perClub.set(a.owner_id, (perClub.get(a.owner_id) ?? 0) + 1);
      return reply({
        chooseAccount: valid.map((a) => ({ id: a.key, name: (perClub.get(a.owner_id) ?? 0) > 1 ? a.clubName + ' · ' + a.branchName : a.clubName })),
      });
    }

    const account = valid[0]!;

    // One code per minute per number, checked inside the database so two racing
    // requests cannot both win.
    const tooSoon = (await withScope(account.owner_id, async (c) =>
      (await c.query('SELECT gymos.member_login_code_recent($1,$2::interval) AS recent', [phoneHash, RESEND_FLOOR])).rows[0] as { recent: boolean }
    )).recent;
    if (tooSoon) {
      const r = reply({ error: 'tooSoon' }, 429);
      r.headers.set('Retry-After', '60');
      return r;
    }

    const code = newCode();
    const codeHash = memberCodeHash(code);

    const line = (await withScope(account.owner_id, async (c) =>
      (await c.query(
        "SELECT branch,session_id FROM gymos.whatsapp_provider_connections WHERE owner_id=$1 AND provider='wppconnect' AND status='CONNECTED' ORDER BY updated_at DESC LIMIT 1",
        [account.owner_id]
      )).rows[0] as { branch?: string; session_id?: string } | undefined
    )) as { branch?: string; session_id?: string } | undefined;

    const text = otpMessage(code, 'ar');

    // Decide the channel before anything is sent: a club with no line and no
    // gateway must get a plain answer, not a code that goes nowhere.
    let smsBranch: string | null = null;
    if (!(line?.session_id && line.branch)) {
      for (const branch of branchesOf.length ? branchesOf : [{ id: account.branch }]) {
        try {
          await resolveSmsConnection(account.owner_id, branch.id, process.env.GYMOS_SMS_CONNECTIONS ?? '[]');
          smsBranch = branch.id;
          break;
        } catch {
          /* try the next branch */
        }
      }
    }

    const plan = memberCodeDeliveryAnswer({ line, smsAvailable: smsBranch !== null });
    if (plan.channel === 'none') return reply({ error: 'noChannel' }, 503);

    const issued = (await withScope(account.owner_id, async (c) =>
      (await c.query('SELECT gymos.member_login_code_issue($1,$2,$3,$4,$5,$6,$7::interval) AS ok', [
        phoneHash, codeHash, account.owner_id, account.member_id, account.branch, account.version, CODE_TTL,
      ])).rows[0] as { ok: boolean }
    )).ok;
    if (!issued) return reply({ error: 'unavailable' }, 503);

    if (plan.channel === 'whatsapp') {
      const id = createHash('sha256').update(['member-login', account.owner_id, account.member_id, phone, String(Date.now())].join('|')).digest('hex');
      const inserted = (await withScope(account.owner_id, async (c) =>
        (await c.query(
          `INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,provider,session_id,message_type,payload)
           VALUES($1,$2,$3,$4,'member-login-code',$5,'pending','wppconnect',$6,'member_login_code',$7) ON CONFLICT DO NOTHING RETURNING id`,
          [account.owner_id, id, plan.branch, account.member_id, id, plan.session, JSON.stringify({ to: phone, text })]
        )).rows.length
      )) > 0;
      if (!inserted) return reply({ error: 'unavailable' }, 503);
      wakeWppWorker('memberLoginCode');
      return reply({ ok: true, channel: 'whatsapp' });
    }

    try {
      const config = await resolveSmsConnection(account.owner_id, smsBranch!, process.env.GYMOS_SMS_CONNECTIONS ?? '[]');
      await submitSms(config, phone, text);
      return reply({ ok: true, channel: 'sms' });
    } catch {
      return reply({ error: 'noChannel' }, 503);
    }
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}
