import { normalizePairingCode } from '../../../lib/wppconnect';
import { describeDecision, describeSkip, pickWelcomeReply, routeInbound, ruleAcceptsIntent } from '../../../lib/whatsapp-router';
import { lastSentByRuleForThread, recordReplyQueued } from '../../../lib/whatsapp-reply-ledger';
import { readInboundSender, readInboundText, replyAddress, senderDisplay, senderThreadKey } from '../../../lib/wpp-inbound';
import { drainStaffNotifications, queueStaffNotification } from '../../../lib/whatsapp-notify';
import { recordSalesInbound } from '../../../lib/sales-inbound';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { getPool } from '../../../lib/database';
import { reply, readSpaceCore } from '../../../lib/server-workspace';
import { ackMessageId, outboxReceiptSql, receiptFromAck } from '../../../lib/whatsapp-receipts';
import { evaluateAutoReplyWithTrace, renderWhatsAppText, verifyWorkerRequest, wakeWppWorker } from '../../../lib/wppconnect';
import { whatsappPhone } from '../../../lib/whatsapp';
import { workerBridge } from '../../../lib/whatsapp-bridge';
import { clubDay } from '../../../lib/club-day';
import { composeProviderMessageId } from '../../../lib/wpp-provider-key';

/**
 * Store one inbound message, once.
 *
 * The database owns the "once": the unique index on (owner_id, provider_message_id) turns a
 * redelivery into a no-op instead of a second row. A read followed by a write cannot do that - on
 * 24 Dec three different messages in one chat shared one provider id, so the read answered "seen"
 * for messages that had never been stored.
 *
 * On a database that has not taken that index yet the insert raises 42P10 (no matching
 * constraint); the savepoint undoes only this insert and the pre-check recognises a redelivery,
 * so this code is correct whether the index is applied before or after it.
 */
async function storeInboundOnce(
  client: { query: (text: string, values?: unknown[]) => Promise<{ rowCount: number | null }> },
  conn: { owner_id: string; branch: string },
  row: { messageId: string; inboxId: string; provider: string; msgId: string | null; bodyText: string; senderRef: string | null; senderName: string }
): Promise<boolean> {
  const insert = (sql: string) =>
    client.query(sql, [conn.owner_id, row.messageId, row.inboxId, conn.branch, row.provider, row.msgId, row.bodyText, row.senderRef, row.senderName]);
  const columns =
    'INSERT INTO gymos.whatsapp_messages(owner_id, id, inbox_id, branch, direction, provider, provider_message_id, body, status, sender_ref, sender_name)\n' +
    "       VALUES($1, $2, $3, $4, 'inbound', $5, $6, $7, 'received', $8, $9)";
  await client.query('SAVEPOINT inbound_insert');
  try {
    const res = await insert(`${columns}\n       ON CONFLICT (owner_id, provider_message_id) WHERE provider_message_id IS NOT NULL DO NOTHING`);
    await client.query('RELEASE SAVEPOINT inbound_insert');
    return (res.rowCount ?? 1) > 0;
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT inbound_insert');
    if (row.msgId) {
      const dup = await client.query(
        'SELECT 1 FROM gymos.whatsapp_messages WHERE owner_id = $1 AND provider_message_id = $2',
        [conn.owner_id, row.msgId]
      );
      if ((dup.rowCount ?? 0) > 0) return false;
    }
    const res = await insert(columns);
    return (res.rowCount ?? 1) > 0;
  }
}

/**
 * Whether an event this route does not handle is shaped like a member's message. Used only to
 * count what would otherwise vanish: a message event under a name we do not know must leave a
 * row, while the bridge's many non-message events must not fill the audit table.
 */
function looksLikeInboundMessage(payload: Record<string, unknown>, event: string): boolean {
  if (!/message/i.test(event)) return false;
  if (payload.fromMe === true) return false;
  if (typeof payload.from !== 'string' || !payload.from) return false;
  return ['body', 'text', 'content', 'caption'].some(
    (key) => typeof payload[key] === 'string' && String(payload[key]).trim().length > 0
  );
}

/** One row per dropped message, so a silent drop cannot happen again. */
async function auditDrop(
  client: { query: (text: string, values?: unknown[]) => Promise<unknown> },
  conn: { owner_id: string; branch: string },
  reason: string,
  rawId: string | null,
  key: string | null,
  extra = ''
) {
  await client.query(
    'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
    [conn.owner_id, randomUUID(), conn.branch, 'wpp-webhook', 'inbound.dropped', `reason=${reason} raw=${rawId ?? '-'} key=${key ?? '-'}${extra ? ' ' + extra : ''}`]
  );
}

/**
 * Authenticated WPPConnect inbound webhook forwarded by the Always-On Worker:
 * - Verifies HMAC + anti-replay timestamp
 * - Deduplicates by provider_message_id
 * - Enforces STOP/opt-out automatically
 * - Links conversation to matching member in the same club & branch
 * - Classifies the message (sales / support / booking / other) before any reply, and hands a
 *   message it cannot place to a person instead of answering it
 * - Evaluates local rule-based Auto-Reply (zero paid AI) with cooldown
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 524288) return reply({ error: 'limit' }, 413);
  if (!verifyWorkerRequest(request, raw)) {
    return reply({ error: 'forbidden' }, 403);
  }

  // Which bridge delivered this event. The worker names itself on the request; a WAHA event
  // arrives through the waha route, which names it there. Rows then say which provider carried
  // the message instead of every message claiming to be from the first bridge the app shipped.
  const provider = workerBridge(request.headers.get('x-whatsapp-bridge'));

  try {
    const payload = JSON.parse(raw) as Record<string, unknown>;
    const event = String(payload.event ?? '');
    const sessionId = String(payload.session ?? '');
    if (!sessionId) {
      // Nothing to attribute the event to: no session means no club, so there is no owner to write
      // an audit row for. The name goes to the log so an unrouted bridge is visible to whoever runs
      // the server, instead of the event disappearing between the worker and the app.
      console.error(`[wpp-inbound] event without a session event=${event.slice(0, 40)}`);
      return reply({ ok: true, ignored: true });
    }

    const client = await getPool().connect();
    // Whether this message queued work for the worker. A queued reply that waits for the next poll
    // is the difference between an answer in a second and an answer in half a minute.
    let queuedForWorker = false;
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.messaging_worker','1',true)");

      const conn = (
        await client.query(
          'SELECT owner_id, branch FROM gymos.whatsapp_provider_connections WHERE session_id = $1',
          [sessionId]
        )
      ).rows[0] as { owner_id: string; branch: string } | undefined;

      if (!conn) {
        await client.query('COMMIT');
        // Same reason as an event with no session: no connection means no club, so there is no
        // owner for a row. The session id is what lets someone match it to a bridge that is alive
        // but whose row is missing, which is exactly the state that loses every message.
        console.error(`[wpp-inbound] unrouted session=${sessionId.slice(0, 60)} event=${event.slice(0, 40)}`);
        return reply({ ok: true, ignored: true });
      }

      if (event === 'qrcode' && typeof payload.qrcode === 'string' && payload.qrcode.length > 20) {
        const qrUrl = payload.qrcode.startsWith('data:image/') ? payload.qrcode : `data:image/png;base64,${payload.qrcode}`;
        await client.query(
          `UPDATE gymos.whatsapp_provider_connections
           SET status = 'WAITING_FOR_QR', desired_action = 'none', qr_data_url = $3, qr_expires_at = now() + interval '90 seconds', updated_at = now()
           WHERE owner_id = $1 AND branch = $2`,
          [conn.owner_id, conn.branch, qrUrl]
        );
      } else if (event === 'phoneCode') {
        const code = normalizePairingCode(payload.phoneCode);
        if (code) {
          await client.query(
            `UPDATE gymos.whatsapp_provider_connections
             SET status = 'WAITING_FOR_QR', desired_action = 'none', qr_data_url = NULL, pairing_code = $3, pairing_code_expires_at = now() + interval '3 minutes', updated_at = now()
             WHERE owner_id = $1 AND branch = $2`,
            [conn.owner_id, conn.branch, code]
          );
        }
      } else if (event === 'status-find') {
        const st = String(payload.status ?? '').toLowerCase();
        if (st === 'islogged' || st === 'inchat') {
          await client.query(
            `UPDATE gymos.whatsapp_provider_connections
             SET status = 'CONNECTED', desired_action = 'none', qr_data_url = NULL, last_connected_at = now(), last_error = NULL, updated_at = now()
             WHERE owner_id = $1 AND branch = $2`,
            [conn.owner_id, conn.branch]
          );
        } else if (st === 'qrreadsuccess') {
          await client.query(
            `UPDATE gymos.whatsapp_provider_connections
             SET status = 'CONNECTING', qr_data_url = NULL, updated_at = now()
             WHERE owner_id = $1 AND branch = $2`,
            [conn.owner_id, conn.branch]
          );
        } else if (
          st === 'autoclosecalled' ||
          st === 'phonenotconnected' ||
          st === 'qrreaderror' ||
          st === 'qrreadfail' ||
          st === 'disconnectedmobile' ||
          st === 'browserclose'
        ) {
          await client.query(
            `UPDATE gymos.whatsapp_provider_connections
             SET status = 'DISCONNECTED', desired_action = 'none', qr_data_url = NULL, last_error = $3, updated_at = now()
             WHERE owner_id = $1 AND branch = $2`,
            [conn.owner_id, conn.branch, st]
          );
          // The server names why it dropped the session; without this row the
          // reason was only visible in the container log.
          await client.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [conn.owner_id, randomUUID(), conn.branch, 'wpp-server', `session.${st}`, '']
          );
        }
      } else if (event === 'onmessage' && payload.fromMe !== true) {
        // The sender is not always a phone: WhatsApp's linked-id addressing sends "<digits>@lid",
        // and a LID must never be stored or shown as a phone number. A phone keeps its exact
        // thread key, so no existing conversation moves.
        const sender = readInboundSender(payload.from);
        const phoneHash = senderThreadKey(sender, (canonical) => createHash('sha256').update(canonical).digest('hex'));
        // A phone is normalized so a member can be matched and the inbox shows a number. A LID is
        // not a phone and is never run through the phone normalizer: the guard below used to
        // require a normalized phone, so every message from a linked id was thrown away while the
        // bridge reported it delivered. A LID has a thread key and a reply address of its own, and
        // those are enough to store it, show it and answer it.
        const normalized = sender.kind === 'phone' ? whatsappPhone('+' + sender.digits) : null;
        const displayPhone = senderDisplay(sender);
        // A linked id is answered at its chat id, not as a phone number: WPP refuses the latter.
        const replyTo = replyAddress(sender, normalized);
        const rawMsgId = typeof payload.id === 'string' ? payload.id.slice(0, 200) : null;
        const msgId = composeProviderMessageId(payload, rawMsgId);
        // The text is not always in `body`: read the other keys the provider uses and record which
        // one carried it, so a lost body is visible instead of silently becoming an empty message.
        const inbound = readInboundText(payload);
        const bodyText = inbound.text;
        const contactName = typeof payload.sender === 'object' && payload.sender
          ? String((payload.sender as { pushname?: unknown; name?: unknown }).pushname ?? (payload.sender as { name?: unknown }).name ?? '').slice(0, 120)
          : '';

        // A group is a thread, not a member. WhatsApp puts the group's id in `from` and the person
        // who wrote in `author`, and the author is a linked id rather than a phone number. The id is
        // kept exactly as it arrived and the name next to it is what WhatsApp sent, if it sent one.
        const isGroup = sender.kind === 'group';
        const senderRef = isGroup && typeof payload.author === 'string' ? payload.author.slice(0, 120) : null;
        const senderName = isGroup ? contactName : '';
        // The thread's own name is the group's, which this payload does not carry: the pushname
        // here belongs to the person, so it is not used as the group's name.
        const threadName = isGroup ? '' : contactName;

        if (!phoneHash) {
          await auditDrop(client, conn, 'no_phone', rawMsgId, msgId, `sender=${sender.kind}`);
          await client.query('COMMIT');
          return reply({ ok: true, ignored: true });
        }

        // Diagnosis for the text: which key carried it, and whether the sender was a phone or a
        // LID. Only written when the answer is not the ordinary one, so it stays rare.
        if (inbound.source !== 'body' || sender.kind !== 'phone') {
          await client.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [conn.owner_id, randomUUID(), conn.branch, 'wpp-webhook', 'inbound.source', `text=${inbound.source} sender=${sender.kind}`]
          );
        }
        // A message whose text did not arrive in a key we read is stored with an empty body.
        // That is a loss the owner must be able to count, so it gets a row too.
        if (!bodyText.trim()) {
          await auditDrop(client, conn, 'no_text', rawMsgId, msgId, `source=${inbound.source}`);
        }

        // The sales desk owns its own branch of this event and nothing else on the route. It runs
        // here, after the sender is normalized and before the club dedupe, so a club session's
        // behaviour is untouched. qrcode, phoneCode, status-find and onack above still run for a
        // sales session: they are what let the line connect and what dates a delivered message.
        if (conn.branch === 'sales') {
          // The sales desk answers gyms by phone number, and a linked id has none: writing a LID
          // into the phone column would put a number nobody owns in front of the person dialling.
          // It is counted instead of stored, so it is a decision and not a disappearance.
          if (!normalized) {
            await auditDrop(client, conn, 'sales_lid', rawMsgId, msgId, `sender=${sender.kind}`);
            await client.query('COMMIT');
            return reply({ ok: true, ignored: true });
          }
          const result = await recordSalesInbound(client, conn.owner_id, { phoneHash, normalized, msgId, bodyText, contactName });
          await client.query('COMMIT');
          return reply(result);
        }

        // Handle opt-out keywords automatically. A group is not a person, so a "stop" typed in a
        // group never unsubscribes the group: the club would stop answering a whole room because
        // one member said stop.
        if (!isGroup && /^(stop|unsubscribe|cancel|end|إلغاء|الغاء|توقف)$/i.test(bodyText.trim())) {
          await client.query(
            'INSERT INTO gymos.whatsapp_optouts(owner_id, phone_hash) VALUES($1, $2) ON CONFLICT DO NOTHING',
            [conn.owner_id, phoneHash]
          );
        }

        // Match member safely within this tenant & branch only
        let matchedMemberId: string | null = null;
        let gymName = 'GymEG';
        let branchName = conn.branch;
        let timeZone = 'Africa/Cairo';
        // Who may be answered at all is the club's decision, and the default is nobody. While the
        // switch is off nothing automatic leaves the app, whatever the router decided: the message
        // is still stored, classified and handed to a person. The router and the rules are left
        // exactly as they are, so a club that turns the switch on gets the old behaviour back.
        // A state that cannot be read is silence, not an answer.
        let inboundReplies = false;
        try {
          const { state } = await readSpaceCore(conn.owner_id);
          gymName = state.settings.name || gymName;
          timeZone = state.settings.timezone || timeZone;
          branchName = state.branches.find((b) => b.id === conn.branch)?.name ?? branchName;
          inboundReplies = state.settings.whatsappInboundReplies === true;
          // Only a phone can belong to a member. Without this guard a LID would be compared as
          // null, and a member whose own phone does not normalize also reads as null - two
          // unrelated threads would collapse onto one member.
          const mem = normalized
            ? state.members.find(
                (m) => m.branch === conn.branch && !m.archived && !m.demo && whatsappPhone(m.phone) === normalized
              )
            : undefined;
          if (mem) matchedMemberId = mem.id;
        } catch {
          // Proceed even if core read is deferred
        }

        const existingInbox = (
          await client.query(
            'SELECT id, last_auto_reply_at FROM gymos.whatsapp_inbox WHERE owner_id = $1 AND branch = $2 AND phone_hash = $3',
            [conn.owner_id, conn.branch, phoneHash]
          )
        ).rows[0] as { id: string; last_auto_reply_at: string | null } | undefined;

        const inboxId = existingInbox?.id ?? randomUUID();
        const isFirstMessage = !existingInbox;

        // Stored before anything reacts to it, and the database decides whether it is new. The
        // thread is only touched after a row was actually stored, so a redelivery cannot inflate
        // the unread count or move the thread's last message time.
        const messageId = randomUUID();
        const stored = await storeInboundOnce(client, conn, { messageId, inboxId, provider, msgId, bodyText, senderRef, senderName });
        if (!stored) {
          await auditDrop(client, conn, 'dup', rawMsgId, msgId);
          await client.query('COMMIT');
          return reply({ ok: true, duplicate: true });
        }

        await client.query(
          `INSERT INTO gymos.whatsapp_inbox(owner_id, id, branch, member_id, phone_hash, display_phone, contact_name, unread_count, last_message_at, kind)
           VALUES($1, $2, $3, $4, $5, $6, $7, 1, now(), $8)
           ON CONFLICT (owner_id, branch, phone_hash) DO UPDATE
           SET member_id = COALESCE(excluded.member_id, gymos.whatsapp_inbox.member_id),
               contact_name = CASE WHEN excluded.contact_name <> '' THEN excluded.contact_name ELSE gymos.whatsapp_inbox.contact_name END,
               kind = excluded.kind,
               unread_count = gymos.whatsapp_inbox.unread_count + 1,
               last_message_at = now()`,
          [conn.owner_id, inboxId, conn.branch, matchedMemberId, phoneHash, displayPhone, threadName, isGroup ? 'group' : 'direct']
        );

        // Committed before anything decides what to do with it. A rule, a router or a notification
        // that throws must not be able to undo the one fact this route exists to keep: the member
        // said something. From here on a failure costs an answer, never the message.
        await client.query('COMMIT');
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.messaging_worker','1',true)");

        if (isGroup) {
          // Nothing answers a group. The router would read one person's words as the whole group's
          // and the club's line would speak into a conversation it shares with everybody in it, so
          // the thread is stored, flagged for a person and left alone. The skip is written down:
          // a group that is never answered must not look like a group nobody read.
          await client.query('UPDATE gymos.whatsapp_inbox SET needs_human = true WHERE owner_id = $1 AND id = $2', [
            conn.owner_id,
            inboxId,
          ]);
          await client.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [conn.owner_id, randomUUID(), conn.branch, 'router', 'router.skip', `skip=group sender=${senderRef ?? '-'}`]
          );
          await client.query('SAVEPOINT group_notify');
          try {
            await queueStaffNotification(client, { ownerId: conn.owner_id, branch: conn.branch, inboxId });
            await client.query('RELEASE SAVEPOINT group_notify');
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT group_notify');
            console.warn('[whatsapp-notify] group alert not queued (migration 20261215170000 applied?)');
          }
          await client.query('COMMIT');
          return reply({ ok: true, stored: true, group: true });
        }

        // Classify before anything answers: the class picks the reply path, and a class the
        // router cannot place is handed to a person rather than answered by a rule. It runs after
        // the message and its thread are committed, so a failure here costs an answer and never
        // the message. See docs/whatsapp-router.md.
        const decision = routeInbound(bodyText);

        // The cooldown gate: when each rule last actually sent on this thread. Per rule, not per
        // thread, so one sales answer cannot silence a support question or a booking request. Read
        // under a savepoint: a database without the ledger migration falls back to no cooldown,
        // which answers a member rather than muting the thread.
        await client.query('SAVEPOINT reply_ledger_read');
        let lastSentByRule: Record<string, string | null> = {};
        try {
          lastSentByRule = await lastSentByRuleForThread(client, conn.owner_id, conn.branch, inboxId);
          await client.query('RELEASE SAVEPOINT reply_ledger_read');
        } catch {
          await client.query('ROLLBACK TO SAVEPOINT reply_ledger_read');
          console.warn('[whatsapp-reply-ledger] cooldown ledger unreadable (migration 20261215180000 applied?)');
        }

        // What the router decided, next to the message and on the thread. Best-effort on purpose:
        // the routing itself is what decides whether a rule may answer, and that must keep working
        // on a database that has not taken the router migration yet. A savepoint keeps a failure
        // here from aborting the whole inbound transaction.
        await client.query('SAVEPOINT router_intent');
        try {
          await client.query(
            'UPDATE gymos.whatsapp_messages SET intent = $3, intent_confidence = $4 WHERE owner_id = $1 AND id = $2',
            [conn.owner_id, messageId, decision.intent, decision.confidence]
          );
          await client.query(
            'UPDATE gymos.whatsapp_inbox SET intent = $3, needs_human = gymos.whatsapp_inbox.needs_human OR $4 WHERE owner_id = $1 AND id = $2',
            [conn.owner_id, inboxId, decision.intent, decision.toHuman]
          );
          await client.query('RELEASE SAVEPOINT router_intent');
        } catch {
          await client.query('ROLLBACK TO SAVEPOINT router_intent');
          console.warn('[whatsapp-router] intent not recorded (migration 20261215160000 applied?)');
        }

        // Evaluate local rule-based Auto-Reply, but only for a class the router is sure of. Below
        // the threshold nothing answers: the thread is flagged for a person and the reason is
        // logged without the message body.
        const optedOut = (await client.query('SELECT gymos.whatsapp_opted_out($1,$2) AS out', [conn.owner_id, phoneHash])).rows[0]?.out === true;
        if (!optedOut && decision.toHuman) {
          // A greeting is the one message that still gets an answer before a person reads it: the
          // club's own welcome text, then the thread waits like any other handoff. Everything else
          // below the threshold stays silent until someone looks.
          if (decision.greeting && inboundReplies) {
            const welcomeRules = (
              await client.query('SELECT * FROM gymos.whatsapp_auto_replies WHERE owner_id = $1 AND branch = $2 AND enabled', [
                conn.owner_id,
                conn.branch,
              ])
            ).rows as Array<{ id: string; enabled: boolean; welcome_text?: string; cooldown_minutes?: number }>;
            const welcome = pickWelcomeReply(welcomeRules, existingInbox?.last_auto_reply_at ?? null, new Date().toISOString(), lastSentByRule);
            if (welcome) {
              const welcomeId = createHash('sha256')
                .update(JSON.stringify([conn.owner_id, 'welcome', inboxId, msgId ?? Date.now()]))
                .digest('hex');
              await client.query(
                `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
                 VALUES($1, $2, $3, $4, $5, $6, 'pending', '${provider}', $7, 'auto_reply', $8)
                 ON CONFLICT DO NOTHING`,
                [
                  conn.owner_id,
                  welcomeId,
                  conn.branch,
                  matchedMemberId ?? inboxId,
                  welcome.ruleId,
                  new Date().toISOString(),
                  sessionId,
                  JSON.stringify({
                    to: replyTo,
                    text: renderWhatsAppText(welcome.template, {
                      name: contactName || normalized || displayPhone,
                      gym: gymName,
                      branch: branchName,
                      date: clubDay(new Date(), timeZone),
                    }),
                  }),
                ]
              );
              // The cooldown starts when the provider accepts the send, not here: a queued reply
              // that fails must not buy silence. The worker report stamps the ledger row.
              await client.query('SAVEPOINT reply_ledger_welcome');
              try {
                await recordReplyQueued(client, {
                  ownerId: conn.owner_id,
                  branch: conn.branch,
                  outboxId: welcomeId,
                  inboxId,
                  ruleId: welcome.ruleId,
                  intent: decision.intent,
                });
                await client.query('RELEASE SAVEPOINT reply_ledger_welcome');
              } catch {
                await client.query('ROLLBACK TO SAVEPOINT reply_ledger_welcome');
                console.warn('[whatsapp-reply-ledger] welcome reply not recorded (migration 20261215180000 applied?)');
              }
              queuedForWorker = true;
            }
          } else if (decision.greeting) {
            // The greeting would have been answered and the switch is off, so it was not. The
            // reason goes in the log without the message body, the same way an opt-out does.
            await client.query(
              'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
              [conn.owner_id, randomUUID(), conn.branch, 'router', 'router.skip', describeSkip(decision, [], 'replies_off')]
            );
          }
          await client.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [conn.owner_id, randomUUID(), conn.branch, 'router', 'router.handoff', describeDecision(decision)]
          );
          // Somebody has to answer this one, and the inbox alone tells nobody. One alert per
          // thread per ten minutes; the drain runs after the response so a slow push never
          // delays the provider. Best-effort under a savepoint, for the same reason the intent
          // writes are: a missing or unreadable notifications table must never fail the inbound.
          await client.query('SAVEPOINT router_notify');
          try {
            await queueStaffNotification(client, { ownerId: conn.owner_id, branch: conn.branch, inboxId });
            await client.query('RELEASE SAVEPOINT router_notify');
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT router_notify');
            console.warn('[whatsapp-notify] alert not queued (migration 20261215170000 applied?)');
          }
        } else if (optedOut) {
          // Opted out: nothing may answer, and the reason is worth a line of its own so a thread
          // that goes quiet is explainable from the audit log alone.
          await client.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [conn.owner_id, randomUUID(), conn.branch, 'router', 'router.skip', describeSkip(decision, [], 'opt_out')]
          );
        } else if (!optedOut && !inboundReplies) {
          // The router was sure enough for a rule to answer, but the club switch is off. Nothing is
          // sent, and the thread is flagged for a person and alerted on exactly as a handoff would
          // be: silence must never mean nobody sees it.
          await client.query(
            'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
            [conn.owner_id, randomUUID(), conn.branch, 'router', 'router.skip', describeSkip(decision, [], 'replies_off')]
          );
          await client.query('UPDATE gymos.whatsapp_inbox SET needs_human = true WHERE owner_id = $1 AND id = $2', [
            conn.owner_id,
            inboxId,
          ]);
          await client.query('SAVEPOINT replies_off_notify');
          try {
            await queueStaffNotification(client, { ownerId: conn.owner_id, branch: conn.branch, inboxId });
            await client.query('RELEASE SAVEPOINT replies_off_notify');
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT replies_off_notify');
            console.warn('[whatsapp-notify] alert not queued (migration 20261215170000 applied?)');
          }
        } else if (!optedOut) {
          const autoRules = (
            await client.query('SELECT * FROM gymos.whatsapp_auto_replies WHERE owner_id = $1 AND branch = $2 AND enabled', [
              conn.owner_id,
              conn.branch,
            ])
          ).rows.filter((rule) => ruleAcceptsIntent((rule as { intents?: unknown }).intents, decision.intent));
          const { match, skips } = evaluateAutoReplyWithTrace({
            rules: autoRules,
            inboundText: bodyText,
            isFirstMessage,
            lastAutoReplyAt: existingInbox?.last_auto_reply_at ?? null,
            lastSentByRule,
            nowIso: new Date().toISOString(),
            timeZone,
            vars: {
              name: contactName || normalized || displayPhone,
              gym: gymName,
              branch: branchName,
              date: clubDay(new Date(), timeZone),
            },
          });

          if (match) {
            const outId = createHash('sha256')
              .update(JSON.stringify([conn.owner_id, 'autoreply', inboxId, msgId ?? Date.now()]))
              .digest('hex');
            await client.query(
              `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
               VALUES($1, $2, $3, $4, $5, $6, 'pending', '${provider}', $7, 'auto_reply', $8)
               ON CONFLICT DO NOTHING`,
              [
                conn.owner_id,
                outId,
                conn.branch,
                matchedMemberId ?? inboxId,
                match.matchedRuleId,
                new Date().toISOString(),
                sessionId,
                JSON.stringify({ to: replyTo, text: match.replyText }),
              ]
            );
            // A rule answered, so the thread is not waiting on a person any more. The cooldown is
            // stamped by the worker report when the send is accepted, not here.
            await client.query('UPDATE gymos.whatsapp_inbox SET needs_human = false WHERE owner_id = $1 AND id = $2', [
              conn.owner_id,
              inboxId,
            ]);
            await client.query('SAVEPOINT reply_ledger_queued');
            try {
              await recordReplyQueued(client, {
                ownerId: conn.owner_id,
                branch: conn.branch,
                outboxId: outId,
                inboxId,
                ruleId: match.matchedRuleId,
                intent: decision.intent,
              });
              await client.query('RELEASE SAVEPOINT reply_ledger_queued');
            } catch {
              await client.query('ROLLBACK TO SAVEPOINT reply_ledger_queued');
              console.warn('[whatsapp-reply-ledger] reply not recorded (migration 20261215180000 applied?)');
            }
            queuedForWorker = true;
          } else {
            // Nothing answered a message the router was sure of. That decision is logged too, with
            // the rule that was skipped and why, so a silent swallow cannot look like a delivery
            // that never happened. No message body: only the class, the rules and the reason.
            await client.query(
              'INSERT INTO gymos.whatsapp_audit_logs(owner_id, id, branch, actor, action, detail) VALUES($1, $2, $3, $4, $5, $6)',
              [conn.owner_id, randomUUID(), conn.branch, 'router', 'router.skip', describeSkip(decision, skips)]
            );
          }
        }
      } else if (event === 'onack') {
        // The id arrives as `id` from the socket event; some builds name it `messageId`. Reading
        // both means a shape change upstream cannot silently drop every receipt, which is how
        // this went unnoticed for a day: no ack ever reached the outbox and nothing said so.
        const ackId = ackMessageId(payload);
        const ackStatus = receiptFromAck(payload.ack);
        if (!ackId) {
          // The ack arrived and its id was in a shape we do not read. Say so, keys only:
          // an unreadable ack and an ack that never came must not look the same.
          console.warn(`[whatsapp-receipt] ack without a readable id ack=${String(payload.ack).slice(0, 12)} idType=${typeof payload.id} keys=${Object.keys(payload).slice(0, 10).join(',')}`);
        } else if (ackStatus) {
          const messages = await client.query(
            'UPDATE gymos.whatsapp_messages SET status = $3 WHERE owner_id = $1 AND provider_message_id = $2',
            [conn.owner_id, ackId, ackStatus]
          );
          // The same receipt for an automated send: what the phone did, next to what the
          // provider accepted. Only ever moves forward, so an older ack cannot undo it.
          // A receipt is the secondary fact here: if it cannot be written (an unapplied
          // migration, a locked row) the manual-chat status above still stands and the ack
          // is still acknowledged, rather than the provider retrying a whole batch.
          let outboxRows = -1;
          try {
            const outbox = await client.query(outboxReceiptSql(), [conn.owner_id, ackId, ackStatus]);
            outboxRows = outbox.rowCount ?? 0;
          } catch {
            console.warn(`[whatsapp-receipt] outbox update skipped for ${conn.owner_id.slice(0, 12)}… ack=${ackStatus}`);
          }
          // One line per ack, always. A receipt that matches nothing is the difference between
          // "the phone never acknowledged" and "we could not match the id", and without this
          // line both look the same from the outbox counts. messages=0 outbox=0 means the id
          // matched nothing at all; messages=1 outbox=0 means the two tables hold the same
          // message under different ids. Ids are not bodies, so they are safe to log.
          console.log(`[whatsapp-receipt] ack=${String(payload.ack)} status=${ackStatus} id=${ackId.slice(0, 32)} messages=${messages.rowCount ?? 0} outbox=${outboxRows}`);
        } else {
          // An ack we cannot map is not a no-op: it means the provider's numbering moved.
          console.warn(`[whatsapp-receipt] unmapped ack=${String(payload.ack).slice(0, 12)} keys=${Object.keys(payload).slice(0, 8).join(',')}`);
        }
      } else if (looksLikeInboundMessage(payload, event)) {
        // An event this route does not handle, carrying what is plainly a member's message. It is
        // not stored, so it is counted: a provider renaming an event has to show up as rows here,
        // not as an inbox that quietly stops receiving.
        await auditDrop(client, conn, 'event', null, null, `event=${event.slice(0, 40)}`);
      }

      await client.query('COMMIT');
      // Tell the worker there is work, the same way every other send path does. Without this a
      // queued reply waits for the next poll: measured 31 s on 15 Dec, against ~1 s when woken.
      if (queuedForWorker) wakeWppWorker('autoReply');
      // The alert is queued in the same transaction as the message, so it exists only if the
      // message does; it is sent after the response. `after()` is a no-op outside a request.
      try {
        const { after } = createRequire(import.meta.url)('next/server') as { after: (work: () => Promise<void>) => void };
        after(() => drainStaffNotifications(conn.owner_id).then(() => undefined).catch(() => undefined));
      } catch {
        void drainStaffNotifications(conn.owner_id).catch(() => undefined);
      }
      return reply({ ok: true });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}
