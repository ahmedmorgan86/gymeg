import {randomBytes} from 'node:crypto';
import {getPool,withScope} from '../../../../lib/database';
import {readSpaceSlice,reply,sameOrigin,requestClientIp} from '../../../../lib/server-workspace';
import {memberCodeHash,memberCookie} from '../../../../lib/member-code';
import {normalizeMemberPhone} from '../../../../lib/member-phone';
import {licenseState,type License} from '../../../../lib/licensing';
import {normalizeLicense} from '../../../../lib/commercial';
import {isFirestorePersistence} from '../../../../lib/firestore-db';

export const dynamic = 'force-dynamic';

/**
 * Member sign-in, step two: the code is the credential. A correct code mints the
 * same member session the PIN door mints, so nothing about per-gym isolation
 * changes; a wrong or stale one says which, because a member staring at a form
 * deserves to know whether to ask for a new code.
 */

const VERIFY_LIMIT = 10; // attempts per number per 15 minutes

function sessionReply(token: string, maxAge: number) {
  const r = reply({ ok: true });
  r.headers.append('Set-Cookie', `${memberCookie}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
  return r;
}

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

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({ error: 'invalid' }, 415);

  let body: { phone?: unknown; code?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 2048) return reply({ error: 'invalid' }, 413);
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply({ error: 'invalid' }, 400);
  }

  const phone = normalizeMemberPhone(body.phone);
  const code = typeof body.code === 'string' ? body.code.trim().replace(/\s/g, '') : '';
  if (!phone) return reply({ error: 'invalidPhone' }, 400);
  if (!/^[0-9]{6}$/.test(code)) return reply({ error: 'invalidCode' }, 400);
  if (isFirestorePersistence()) return reply({ error: 'unavailable' }, 503);

  const phoneHash = memberCodeHash(phone);
  const ip = requestClientIp(request);

  try {
    const client = await getPool().connect();
    try {
      // set_config(..., true) is transaction-local: outside a transaction the RLS
      // setting is gone by the time the INSERT runs and every send fails.
      await client.query('BEGIN');
      if (!(await consumeBucket(client, memberCodeHash('member-code-verify-ip:' + ip), 30))) {
        const r = reply({ error: 'rateLimit' }, 429);
        r.headers.set('Retry-After', '900');
        return r;
      }
      if (!(await consumeBucket(client, memberCodeHash('member-code-verify:' + phoneHash), VERIFY_LIMIT))) {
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

    const result = (await getPool().query('SELECT owner_id,member_id,branch,version,state FROM gymos.member_login_code_consume($1,$2)', [phoneHash, memberCodeHash(code)])).rows[0] as
      | { owner_id?: string; member_id?: string; branch?: string; version?: number; state: string }
      | undefined;

    const state = result?.state ?? 'none';
    if (state === 'wrong') return reply({ error: 'wrongCode' }, 401);
    if (state === 'expired') return reply({ error: 'codeExpired' }, 401);
    if (state === 'locked') return reply({ error: 'codeLocked' }, 429);
    if (state !== 'ok' || !result?.owner_id || !result.member_id || !result.branch || !result.version) {
      return reply({ error: 'noCode' }, 401);
    }

    // The membership must still be real at the moment the session is minted: the
    // record exists, it carries this phone, it is not demo or archived, and the
    // club can still write. A code is not a way around any of that.
    const { state: space } = await readSpaceSlice(result.owner_id, { collections: ['members'], ids: [result.member_id], branches: [result.branch] });
    const record = space.members.find((m) => m.id === result.member_id && m.branch === result.branch && !m.demo && !m.archived && normalizeMemberPhone(m.phone) === phone);
    if (!record) return reply({ error: 'noMember' }, 401);

    const licence = await withScope(result.owner_id, async (c) =>
      (await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1', [result.owner_id])).rows[0] as License | undefined
    );
    if (licence && !licenseState(normalizeLicense(licence)).writable) return reply({ error: 'unavailable' }, 503);

    const token = randomBytes(32).toString('hex');
    await withScope(result.owner_id, async (c) => {
      await c.query('DELETE FROM gymos.member_code_sessions WHERE owner_id=$1 AND expires_at<now()', [result.owner_id]);
      await c.query(
        "INSERT INTO gymos.member_code_sessions(session_hash,owner_id,member_id,version,expires_at) VALUES($1,$2,$3,$4,now()+interval '7 days')",
        [memberCodeHash(token), result.owner_id, result.member_id, result.version]
      );
    });
    return sessionReply(token, 7 * 86400);
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}
