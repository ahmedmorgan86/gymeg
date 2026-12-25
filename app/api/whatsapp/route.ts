import { licenseState, CommercialError } from '../../lib/licensing';
import {activeBridge} from '../../lib/whatsapp-bridge';
import {outboxProvider} from '../../lib/whatsapp-outbox-provider';
import { createHash, randomUUID } from 'node:crypto';
import { context, readSpaceCore, readSpaceMeta, reply, sameOrigin } from '../../lib/server-workspace';
import { assertRequestTenant } from '../../lib/request-tenant';
import { withScope } from '../../lib/database';
import { whatsappPhone, whatsappRule } from '../../lib/whatsapp';
import { memberWhatsAppEnabled, runWhatsApp, syncManualRemindersToWppOutbox } from '../../lib/whatsapp-server';
import { autoReplyRuleSchema, deriveWppSessionId, normalizePairingPhone, wakeWppWorker } from '../../lib/wppconnect';
import { isFirestorePersistence } from '../../lib/firestore-db';
import { connectWhatsApp, disconnectWhatsApp, runWhatsAppFirestore, saveWhatsAppRule, whatsappEncryptionReady, whatsappSettings } from '../../lib/firestore-whatsapp';
import { clubDay } from '../../lib/club-day';
import { readMessagePage } from '../../lib/whatsapp-messages-page.ts';
import { readListPage } from '../../lib/whatsapp-lists.ts';

// One page of each list. These are the sizes the screen always showed; the rest is now
// reachable by cursor instead of being cut off at the cap.
const OUTBOX_PAGE = 100;
const INBOX_PAGE = 50;
const AUDIT_PAGE = 30;

async function access(request: Request) {
  const ctx = await context();
  if (!ctx || !['owner', 'manager'].includes(ctx.role)) throw Error('forbidden');
  assertRequestTenant(request, ctx.tenantId, Boolean(ctx.license));
  const branch = new URL(request.url).searchParams.get('branch') ?? '';
  const { state } = await (process.env.GYMOS_WHATSAPP_READS === '1' ? readSpaceMeta(ctx.owner) : readSpaceCore(ctx.owner));
  if (!state.branches.some((b) => b.id === branch) || (ctx.branches && !ctx.branches.includes(branch))) throw Error('forbidden');
  return { ctx, branch };
}

function normalizePhoneInput(raw: string) {
  const cleaned = raw.replace(/[\s()-]/g, '').replace(/^00/, '+');
  if (/^01[0125][0-9]{8}$/.test(cleaned)) return '20' + cleaned.slice(1);
  return whatsappPhone(raw);
}

export async function GET(request: Request) {
  try {
    const { ctx, branch } = await access(request);
    if (isFirestorePersistence()) {
      return reply({
        ...await whatsappSettings(ctx.owner, branch),
        encryptionReady: whatsappEncryptionReady(),
        automaticSchedule: 'Daily; manual Run available',
        wppSupported: false,
      });
    }

    // Each list pages by cursor: the row's own timestamp and id, so a club with more
    // conversations, more sends or more audit rows than one page can reach the rest, and a
    // page never shifts when a row is written between two requests.
    const listParams = new URL(request.url).searchParams;

    const data = await withScope(ctx.owner, async (c) => {
      const connection = (await c.query('SELECT phone_id,api_version,updated_at FROM gymos.whatsapp_connections WHERE owner_id=$1 AND branch=$2', [ctx.owner, branch])).rows[0] ?? null;
      const rules = (await c.query('SELECT payload FROM gymos.whatsapp_rules WHERE owner_id=$1 AND branch=$2', [ctx.owner, branch])).rows.map((r) => r.payload);
      const outboxPage = await readListPage<{ id: string; updated_at: Date | string }>(c, {
        table: 'gymos.whatsapp_outbox', select: 'id,member_id,status,error,delivery_status,delivery_updated_at,updated_at',
        owner: ctx.owner, branch, at: 'updated_at', size: OUTBOX_PAGE, before: listParams.get('outboxBefore'),
      });
      const outbox = outboxPage.rows;
      const outboxMore = outboxPage.more;
      const outboxNext = outboxPage.next;

      let wppConnection = null;
      let inbox: unknown[] = [];
      let autoReplies: unknown[] = [];
      let auditLogs: unknown[] = [];
      let inboxMore = false;
      let inboxNext: string | null = null;
      let auditMore = false;
      let auditNext: string | null = null;
      try {
        wppConnection = (await c.query(
          'SELECT provider, status, connected_phone, qr_data_url, qr_expires_at, pairing_phone, CASE WHEN pairing_code_expires_at > now() THEN pairing_code END AS pairing_code, pairing_code_expires_at, last_connected_at, last_error, daily_limit, sent_today, updated_at FROM gymos.whatsapp_provider_connections WHERE owner_id=$1 AND branch=$2',
          [ctx.owner, branch]
        )).rows[0] ?? null;
        // The router's two columns arrive with migration 20261215160000. Until it lands the inbox
        // still opens, just without the class and the needs-staff mark, so a deploy cannot blank
        // the inbox for a club. A savepoint keeps the failed statement from aborting the read.
        await c.query('SAVEPOINT router_columns');
        try {
          const inboxPage = await readListPage<{ id: string; last_message_at: Date | string }>(c, {
            table: 'gymos.whatsapp_inbox', select: 'id, member_id, display_phone, contact_name, assigned_to, status, unread_count, last_message_at, intent, needs_human',
            owner: ctx.owner, branch, at: 'last_message_at', size: INBOX_PAGE, before: listParams.get('inboxBefore'),
          });
          inbox = inboxPage.rows;
          inboxMore = inboxPage.more;
          inboxNext = inboxPage.next;
          await c.query('RELEASE SAVEPOINT router_columns');
        } catch {
          await c.query('ROLLBACK TO SAVEPOINT router_columns');
          const inboxPage = await readListPage<{ id: string; last_message_at: Date | string }>(c, {
            table: 'gymos.whatsapp_inbox', select: 'id, member_id, display_phone, contact_name, assigned_to, status, unread_count, last_message_at',
            owner: ctx.owner, branch, at: 'last_message_at', size: INBOX_PAGE, before: listParams.get('inboxBefore'),
          });
          inbox = inboxPage.rows;
          inboxMore = inboxPage.more;
          inboxNext = inboxPage.next;
        }
        autoReplies = (await c.query(
          'SELECT id, enabled, name, keywords, reply_text, welcome_text, off_hours_text, active_days, start_hour, end_hour, handoff_to_staff, cooldown_minutes FROM gymos.whatsapp_auto_replies WHERE owner_id=$1 AND branch=$2 ORDER BY updated_at DESC LIMIT 30',
          [ctx.owner, branch]
        )).rows;
        const auditPage = await readListPage<{ id: string; created_at: Date | string }>(c, {
          table: 'gymos.whatsapp_audit_logs', select: 'id, actor, action, detail, created_at',
          owner: ctx.owner, branch, at: 'created_at', size: AUDIT_PAGE, before: listParams.get('auditBefore'),
        });
        auditLogs = auditPage.rows;
        auditMore = auditPage.more;
        auditNext = auditPage.next;
      } catch {
        // Migration 20261127000000 not yet applied on DB; gracefully omit extended tables
      }

      return { connection, rules, outbox, outboxMore, outboxNext, wppConnection, inbox, inboxMore, inboxNext, autoReplies, auditLogs, auditMore, auditNext };
    });

    return reply({ ...data, encryptionReady: true, wppSupported: true, automaticSchedule: 'Every 5 minutes; manual Run available' });
  } catch (e) {
    if (e instanceof CommercialError) return reply({ error: e.code }, e.status);
    return reply({ error: e instanceof Error && e.message === 'forbidden' ? 'forbidden' : 'unavailable' }, e instanceof Error && e.message === 'forbidden' ? 403 : 503);
  }
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
    const { ctx, branch } = await access(request);
    if (ctx.license && !licenseState(ctx.license).writable) return reply({ error: 'licenseReadOnly' }, 403);
    const raw = await request.text();
    if (raw.length > 20000) return reply({ error: 'limit' }, 413);
    const body = JSON.parse(raw);

    if (isFirestorePersistence()) {
      if (body.action === 'connect') {
        if (!/^[0-9]{5,30}$/.test(body.phoneId) || !/^v[0-9]{2}\.0$/.test(body.apiVersion) || typeof body.token !== 'string' || body.token.length < 20 || body.token.length > 5000) return reply({ error: 'invalid' }, 400);
        await connectWhatsApp(ctx.owner, branch, body.phoneId, body.apiVersion, body.token);
        return reply({ ok: true });
      }
      if (body.action === 'disconnect') {
        await disconnectWhatsApp(ctx.owner, branch);
        return reply({ ok: true });
      }
      if (body.action === 'rule') {
        const saved = await saveWhatsAppRule(ctx.owner, branch, body.rule);
        return saved ? reply({ ok: true }) : reply({ error: 'limit' }, 400);
      }
      if (body.action === 'run') return reply(await runWhatsAppFirestore(ctx.owner, branch));
      return reply({ error: 'postgresRequiredForWppConnect' }, 400);
    }

    // Legacy Meta Cloud API actions (preserved unchanged)
    if (body.action === 'connect') {
      if (!/^[0-9]{5,30}$/.test(body.phoneId) || !/^v[0-9]{2}\.0$/.test(body.apiVersion) || typeof body.token !== 'string' || body.token.length < 20 || body.token.length > 5000) return reply({ error: 'invalid' }, 400);
      const cipher = await withScope(ctx.owner, async (c) => (await c.query('SELECT gymos.messaging_encrypt($1,$2) AS cipher', [branch, body.token])).rows[0].cipher);
      await withScope(ctx.owner, (c) => c.query('INSERT INTO gymos.whatsapp_connections(owner_id,branch,phone_id,api_version,token_cipher) VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner_id,branch) DO UPDATE SET phone_id=excluded.phone_id,api_version=excluded.api_version,token_cipher=excluded.token_cipher,updated_at=now()', [ctx.owner, branch, body.phoneId, body.apiVersion, cipher]));
      return reply({ ok: true });
    }
    if (body.action === 'disconnect') {
      await withScope(ctx.owner, async (c) => {
        await c.query('DELETE FROM gymos.whatsapp_connections WHERE owner_id=$1 AND branch=$2', [ctx.owner, branch]);
        await c.query("UPDATE gymos.whatsapp_outbox SET status='cancelled' WHERE owner_id=$1 AND branch=$2 AND status='pending'", [ctx.owner, branch]);
      });
      return reply({ ok: true });
    }
    if (body.action === 'rule') {
      const res = await withScope(ctx.owner, async (c) => {
        const previous = typeof body.rule?.id === 'string' ? (await c.query('SELECT payload FROM gymos.whatsapp_rules WHERE owner_id=$1 AND id=$2 AND branch=$3', [ctx.owner, body.rule.id, branch])).rows[0] : null;
        const rule = whatsappRule.parse({ ...body.rule, id: previous?.payload.id ?? randomUUID(), branch, createdAt: previous?.payload.createdAt ?? new Date().toISOString() });
        if (!previous) {
          const count = Number((await c.query('SELECT count(*) FROM gymos.whatsapp_rules WHERE owner_id=$1', [ctx.owner])).rows[0].count);
          if (count >= 100) return { error: 'limit', status: 400 };
        }
        await c.query('INSERT INTO gymos.whatsapp_rules(owner_id,id,branch,payload) VALUES($1,$2,$3,$4) ON CONFLICT(owner_id,id) DO UPDATE SET payload=excluded.payload WHERE gymos.whatsapp_rules.branch=excluded.branch', [ctx.owner, rule.id, branch, JSON.stringify(rule)]);
        return { ok: true, status: 200 };
      });
      if (res.error) return reply({ error: res.error }, res.status);
      return reply({ ok: true });
    }
    if (body.action === 'run') return reply(await runWhatsApp(ctx.owner, branch));

    // WPPConnect Multi-Tenant & Inbox Actions
    const sessionId = deriveWppSessionId(ctx.owner, branch);

    if (body.action === 'provider.select') {
      // WAHA is a bridge the app can carry messages on, so it is a provider a club may pick.
      const provider = body.provider === 'wppconnect' || body.provider === 'manual' || body.provider === 'waha' ? body.provider : 'meta';
      const dailyLimit = typeof body.dailyLimit === 'number' && Number.isFinite(body.dailyLimit) ? Math.min(5000, Math.max(1, Math.round(body.dailyLimit))) : 250;
      await withScope(ctx.owner, (c) =>
        c.query(
          `INSERT INTO gymos.whatsapp_provider_connections(owner_id, branch, provider, session_id, daily_limit)
           VALUES($1, $2, $3, $4, $5)
           ON CONFLICT(owner_id, branch) DO UPDATE
           SET provider = excluded.provider, daily_limit = excluded.daily_limit, updated_at = now()`,
          [ctx.owner, branch, provider, sessionId, dailyLimit]
        )
      );
      return reply({ ok: true });
    }

    if (body.action === 'wpp.connect') {
      // Which bridge this connection is for. The default is still wppconnect, so a deploy that
      // does not set WHATSAPP_BRIDGE behaves exactly as before; a WAHA cutover flips one flag and
      // the connection the panel creates is a WAHA one, which is what the WAHA worker then claims.
      const bridge = activeBridge();
      const pairingPhone = body.phone === undefined || body.phone === null || body.phone === '' ? null : normalizePairingPhone(body.phone);
      if (body.phone !== undefined && body.phone !== null && body.phone !== '' && !pairingPhone) return reply({ error: 'invalidPhone' }, 400);
      const refreshed = await withScope(ctx.owner, async (c) => {
        const current = (await c.query(
          'SELECT status FROM gymos.whatsapp_provider_connections WHERE owner_id = $1 AND branch = $2',
          [ctx.owner, branch]
        )).rows[0] as { status: string } | undefined;
        // A number that is already linked must not be torn down into a new pairing.
        // The worker only refreshes the live session and reports what it finds.
        if (current?.status === 'CONNECTED') {
          await c.query(
            "UPDATE gymos.whatsapp_provider_connections SET desired_action = 'status', updated_at = now() WHERE owner_id = $1 AND branch = $2",
            [ctx.owner, branch]
          );
          await c.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [ctx.owner, randomUUID(), branch, ctx.user.displayName, 'wpp.status_refresh_requested', 'already_connected']
          );
          return true;
        }
        await c.query(
          `INSERT INTO gymos.whatsapp_provider_connections(owner_id, branch, provider, session_id, status, desired_action, last_error, qr_data_url, pairing_phone)
           VALUES($1, $2, '${bridge}', $3, 'STARTING', 'connect', NULL, NULL, $4)
           ON CONFLICT(owner_id, branch) DO UPDATE
           SET provider = '${bridge}', session_id = excluded.session_id, status = 'STARTING', desired_action = 'connect', last_error = NULL, qr_data_url = NULL, qr_expires_at = NULL, pairing_phone = $4, pairing_code = NULL, pairing_code_expires_at = NULL, updated_at = now()`,
          [ctx.owner, branch, sessionId, pairingPhone]
        );
        await c.query(
          'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
          [ctx.owner, randomUUID(), branch, ctx.user.displayName, 'wpp.connect_requested', pairingPhone ? 'phone_code' : 'qr']
        );
        return false;
      });
      wakeWppWorker('wpp.connect');
      return reply({ ok: true, refreshed });
    }

    if (body.action === 'wpp.refresh') {
      await withScope(ctx.owner, async (c) => {
        const updated = await c.query(
          "UPDATE gymos.whatsapp_provider_connections SET desired_action = 'status', updated_at = now() WHERE owner_id = $1 AND branch = $2 AND provider = 'wppconnect'",
          [ctx.owner, branch]
        );
        if ((updated.rowCount ?? 0) > 0) {
          await c.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [ctx.owner, randomUUID(), branch, ctx.user.displayName, 'wpp.status_refresh_requested', '']
          );
        }
      });
      wakeWppWorker('wpp.refresh');
      return reply({ ok: true });
    }

    if (body.action === 'wpp.disconnect') {
      await withScope(ctx.owner, async (c) => {
        await c.query(
          `UPDATE gymos.whatsapp_provider_connections
           SET status = 'DISCONNECTED', desired_action = 'disconnect', qr_data_url = NULL, connected_phone = NULL, updated_at = now()
           WHERE owner_id = $1 AND branch = $2`,
          [ctx.owner, branch]
        );
        await c.query(
          "UPDATE gymos.whatsapp_outbox SET status = 'cancelled' WHERE owner_id = $1 AND branch = $2 AND provider = 'wppconnect' AND status = 'pending'",
          [ctx.owner, branch]
        );
        await c.query(
          'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
          [ctx.owner, randomUUID(), branch, ctx.user.displayName, 'wpp.disconnect_requested', '']
        );
      });
      wakeWppWorker('wpp.disconnect');
      return reply({ ok: true });
    }

    if (body.action === 'wpp.test') {
      const phone = normalizePhoneInput(String(body.phone ?? ''));
      const text = String(body.text ?? '').trim().slice(0, 1000);
      if (!phone || !text) return reply({ error: 'invalid' }, 400);
      const id = createHash('sha256').update(JSON.stringify([ctx.owner, 'test', branch, phone, randomUUID()])).digest('hex');
      await withScope(ctx.owner, async (c) => {
        // The bridge belongs to the club, not to the deployment: a club moved to WAHA sends its
        // test on WAHA while every other club stays on the sender it already has.
        const bridge = await outboxProvider(c, ctx.owner, branch);
        return c.query(
          `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
           VALUES($1, $2, $3, 'test', 'test', $4, 'pending', $5, $6, 'test', $7)`,
          [ctx.owner, id, branch, new Date().toISOString(), bridge, sessionId, JSON.stringify({ to: phone, text })]
        );
      });
      return reply({ ok: true, id });
    }

    if (body.action === 'wpp.sendReminder') {
      const phone = normalizePhoneInput(String(body.phone ?? ''));
      const text = String(body.text ?? '').trim().slice(0, 1500);
      const memberId = String(body.memberId ?? '').trim().slice(0, 100);
      const templateId = String(body.templateId ?? body.kind ?? 'manual').trim().slice(0, 100);
      if (!phone || !text || !memberId) return reply({ error: 'invalid' }, 400);
      // A manual reminder is still a WhatsApp message to a member. Sending it to
      // someone who never agreed is the same ban risk as an automated one.
      if (!(await memberWhatsAppEnabled(ctx.owner, memberId))) return reply({ error: 'consent' }, 409);
      const id = createHash('sha256').update(JSON.stringify([ctx.owner, 'manual-send', branch, templateId, memberId, randomUUID()])).digest('hex');
      // A failed row for the same member, template and day is queued again; a sent or pending one stays as it is.
      const queued = await withScope(ctx.owner, async (c) => {
        const bridge = await outboxProvider(c, ctx.owner, branch);
        return c.query(
          `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
           VALUES($1, $2, $3, $4, $5, $6, 'pending', $7, $8, 'rule', $9)
           ON CONFLICT (owner_id, rule_id, member_id, occurrence) DO UPDATE
             SET status = 'pending', payload = EXCLUDED.payload, error = NULL, error_code = NULL, attempted_at = NULL, scheduled_at = now()
             WHERE gymos.whatsapp_outbox.status = 'failed'`,
          [ctx.owner, id, branch, memberId, templateId, clubDay(), bridge, sessionId, JSON.stringify({ to: phone, text })]
        );
      });
      if (!queued.rowCount) return reply({ error: 'alreadyQueued' }, 409);
      wakeWppWorker('wpp.sendReminder');
      return reply({ ok: true, id });
    }

    if (body.action === 'wpp.runReminders') {
      const ar = body.lang !== 'en';
      const synced = await syncManualRemindersToWppOutbox(ctx.owner, branch, new Date().toISOString(), ar);
      const ran = await runWhatsApp(ctx.owner, branch);
      return reply({ ok: true, enqueued: synced.enqueued, sent: ran.sent });
    }

    if (body.action === 'inbox.messages') {
      const inboxId = String(body.inboxId ?? '');
      if (!inboxId) return reply({ error: 'invalid' }, 400);
      const page = await withScope(ctx.owner, async (c) => {
        await c.query('UPDATE gymos.whatsapp_inbox SET unread_count = 0 WHERE owner_id = $1 AND id = $2 AND branch = $3', [ctx.owner, inboxId, branch]);
        return readMessagePage({ query: (sql, values) => c.query(sql, values) }, { owner: ctx.owner, inboxId, branch, before: body.before });
      });
      return reply({ ok: true, ...page });
    }

    if (body.action === 'inbox.reply') {
      const inboxId = String(body.inboxId ?? '');
      const text = String(body.text ?? '').trim().slice(0, 2000);
      if (!inboxId || !text) return reply({ error: 'invalid' }, 400);
      const res = await withScope(ctx.owner, async (c) => {
        const conv = (await c.query('SELECT id, display_phone, member_id FROM gymos.whatsapp_inbox WHERE owner_id = $1 AND id = $2 AND branch = $3', [ctx.owner, inboxId, branch])).rows[0] as { id: string; display_phone: string; member_id: string | null } | undefined;
        if (!conv) return { error: 'notFound', status: 404 };
        const msgId = randomUUID();
        const outId = createHash('sha256').update(JSON.stringify([ctx.owner, 'reply', msgId])).digest('hex');
        const bridge = await outboxProvider(c, ctx.owner, branch);
        await c.query(
          `INSERT INTO gymos.whatsapp_messages(owner_id, id, inbox_id, branch, direction, provider, body, status)
           VALUES($1, $2, $3, $4, 'outbound', $5, $6, 'pending')`,
          [ctx.owner, msgId, inboxId, branch, bridge, text]
        );
        await c.query(
          `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
           VALUES($1, $2, $3, $4, 'inbox_reply', $5, 'pending', $6, $7, 'manual_reply', $8)`,
          [ctx.owner, outId, branch, conv.member_id ?? inboxId, new Date().toISOString(), bridge, sessionId, JSON.stringify({ to: conv.display_phone, text })]
        );
        await c.query('UPDATE gymos.whatsapp_inbox SET last_message_at = now() WHERE owner_id = $1 AND id = $2', [ctx.owner, inboxId]);
        return { ok: true, status: 200 };
      });
      if ('error' in res && res.error) return reply({ error: res.error }, res.status);
      return reply({ ok: true });
    }

    if (body.action === 'inbox.assign') {
      const inboxId = String(body.inboxId ?? '');
      const assignedTo = typeof body.assignedTo === 'string' ? body.assignedTo.trim().slice(0, 120) : null;
      if (!inboxId) return reply({ error: 'invalid' }, 400);
      await withScope(ctx.owner, (c) => c.query('UPDATE gymos.whatsapp_inbox SET assigned_to = $4 WHERE owner_id = $1 AND id = $2 AND branch = $3', [ctx.owner, inboxId, branch, assignedTo || null]));
      return reply({ ok: true });
    }

    if (body.action === 'autoreply.save') {
      const parsed = autoReplyRuleSchema.safeParse(body.rule);
      if (!parsed.success) return reply({ error: 'invalid' }, 400);
      const r = parsed.data;
      const id = r.id || randomUUID();
      await withScope(ctx.owner, (c) =>
        c.query(
          `INSERT INTO gymos.whatsapp_auto_replies(owner_id, id, branch, enabled, name, keywords, reply_text, welcome_text, off_hours_text, active_days, start_hour, end_hour, handoff_to_staff, cooldown_minutes, updated_at)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now())
           ON CONFLICT(owner_id, id) DO UPDATE
           SET enabled=excluded.enabled, name=excluded.name, keywords=excluded.keywords, reply_text=excluded.reply_text, welcome_text=excluded.welcome_text, off_hours_text=excluded.off_hours_text, active_days=excluded.active_days, start_hour=excluded.start_hour, end_hour=excluded.end_hour, handoff_to_staff=excluded.handoff_to_staff, cooldown_minutes=excluded.cooldown_minutes, updated_at=now()
           WHERE gymos.whatsapp_auto_replies.branch = excluded.branch`,
          [ctx.owner, id, branch, r.enabled, r.name, r.keywords, r.replyText, r.welcomeText, r.offHoursText, r.activeDays, r.startHour, r.endHour, r.handoffToStaff, r.cooldownMinutes]
        )
      );
      return reply({ ok: true, id });
    }

    if (body.action === 'wpp.sendReminder') {
      const phone = normalizePhoneInput(String(body.phone ?? ''));
      const text = String(body.text ?? '').trim().slice(0, 1500);
      const memberId = String(body.memberId ?? '').trim().slice(0, 100);
      const templateId = String(body.templateId ?? body.kind ?? 'manual').trim().slice(0, 100);
      if (!phone || !text || !memberId) return reply({ error: 'invalid' }, 400);
      // A manual reminder is still a WhatsApp message to a member. Sending it to
      // someone who never agreed is the same ban risk as an automated one.
      if (!(await memberWhatsAppEnabled(ctx.owner, memberId))) return reply({ error: 'consent' }, 409);
      const id = createHash('sha256').update(JSON.stringify([ctx.owner, 'manual-send', branch, templateId, memberId, randomUUID()])).digest('hex');
      // A failed row for the same member, template and day is queued again; a sent or pending one stays as it is.
      const queued = await withScope(ctx.owner, async (c) => {
        const bridge = await outboxProvider(c, ctx.owner, branch);
        return c.query(
          `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
           VALUES($1, $2, $3, $4, $5, $6, 'pending', $7, $8, 'rule', $9)
           ON CONFLICT (owner_id, rule_id, member_id, occurrence) DO UPDATE
             SET status = 'pending', payload = EXCLUDED.payload, error = NULL, error_code = NULL, attempted_at = NULL, scheduled_at = now()
             WHERE gymos.whatsapp_outbox.status = 'failed'`,
          [ctx.owner, id, branch, memberId, templateId, clubDay(), bridge, sessionId, JSON.stringify({ to: phone, text })]
        );
      });
      if (!queued.rowCount) return reply({ error: 'alreadyQueued' }, 409);
      return reply({ ok: true, id });
    }

    if (body.action === 'wpp.runReminders') {
      const ar = body.lang !== 'en';
      const synced = await syncManualRemindersToWppOutbox(ctx.owner, branch, new Date().toISOString(), ar);
      const ran = await runWhatsApp(ctx.owner, branch);
      return reply({ ok: true, enqueued: synced.enqueued, sent: ran.sent });
    }

    if (body.action === 'autoreply.delete') {
      const id = String(body.id ?? '');
      if (!id) return reply({ error: 'invalid' }, 400);
      await withScope(ctx.owner, (c) => c.query('DELETE FROM gymos.whatsapp_auto_replies WHERE owner_id = $1 AND id = $2 AND branch = $3', [ctx.owner, id, branch]));
      return reply({ ok: true });
    }

    return reply({ error: 'invalid' }, 400);
  } catch (e) {
    if (e instanceof CommercialError) return reply({ error: e.code }, e.status);
    return reply({ error: e instanceof Error && e.message === 'forbidden' ? 'forbidden' : 'invalid' }, e instanceof Error && e.message === 'forbidden' ? 403 : 400);
  }
}
