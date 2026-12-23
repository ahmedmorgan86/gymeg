"use client";
import ConfirmButton from '../components/ui/confirm-button';
import DateField from './date-field';
import ManualWhatsApp from './manual-whatsapp';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { GymState, Operation } from './lib/domain';
import { type WhatsAppRule } from './lib/whatsapp';
import { optInGroups, optInShown, optInStateOf, type OptInFilter } from './lib/whatsapp-optin';
import { useConfirmDialog } from '../components/ui/use-confirm-dialog';
import {displayDate,displayDateTime} from './lib/display-date'
import {clearInboxUnread} from './lib/inbox-unread'
const statusLabel=(s:string,ar:boolean)=>(({pending:ar?'بانتظار الإرسال':'Pending',queued:ar?'في الانتظار':'Queued',sending:ar?'جارٍ الإرسال':'Sending',sent:ar?'تم الإرسال':'Sent',delivered:ar?'تم التسليم':'Delivered',received:ar?'مستلمة':'Received',failed:ar?'فشل الإرسال':'Failed',cancelled:ar?'ملغى':'Cancelled',unknown:ar?'غير معروف':'Unknown'} as Record<string,string>)[String(s).toLowerCase()]??s);
const intentLabel=(i:string,ar:boolean)=>(({sales:ar?'بيع':'sales',support:ar?'دعم':'support',booking:ar?'حجز':'booking',other:ar?'غير محدد':'other'} as Record<string,string>)[String(i).toLowerCase()]??i);

const kinds = {
  welcome: ['ترحيب بالأعضاء الجدد', 'Welcome new members'],
  policy: ['ملف سياسات النادي للعضو الجديد', 'Club policy for new members'],
  birthday: ['عيد الميلاد', 'Birthday'],
  occasion: ['مناسبة بتاريخ محدد', 'Dated occasion'],
  absence: ['غياب عن الحضور', 'Attendance gap'],
  renewal: ['قبل انتهاء العضوية', 'Before membership expiry'],
  expired: ['انتهاء العضوية', 'Expired membership'],
} as const;

type WppConn = {
  provider: 'meta' | 'wppconnect' | 'waha' | 'manual';
  status: 'DISCONNECTED' | 'STARTING' | 'WAITING_FOR_QR' | 'QR_EXPIRED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'FAILED';
  connected_phone: string | null;
  qr_data_url: string | null;
  qr_expires_at: string | null;
  pairing_phone?: string | null;
  pairing_code?: string | null;
  pairing_code_expires_at?: string | null;
  last_connected_at: string | null;
  last_error: string | null;
  daily_limit: number;
  sent_today: number;
};

type InboxItem = {
  id: string;
  member_id: string | null;
  display_phone: string;
  contact_name: string;
  assigned_to: string | null;
  status: string;
  unread_count: number;
  last_message_at: string;
  /** What the router decided the last message on this thread was about. */
  intent?: string | null;
  /** True while the thread holds a message the router would not let a rule answer. */
  needs_human?: boolean;
};

type InboxMsg = {
  id: string;
  direction: 'inbound' | 'outbound';
  body: string;
  status: string;
  created_at: string;
};

type AutoReplyRow = {
  id: string;
  enabled: boolean;
  name: string;
  keywords: string[];
  reply_text: string;
  welcome_text: string;
  off_hours_text: string;
  start_hour: number;
  end_hour: number;
  handoff_to_staff: boolean;
  cooldown_minutes: number;
};

type Data = {
  connection: { phone_id: string; api_version: string } | null;
  encryptionReady: boolean;
  wppSupported?: boolean;
  wppConnection?: WppConn | null;
  rules: WhatsAppRule[];
  outbox: { id: string; member_id: string; status: string; error: string; updated_at: string }[];
  inbox?: InboxItem[];
  autoReplies?: AutoReplyRow[];
  auditLogs?: { id: string; actor: string; action: string; detail: string; created_at: string }[];
  // The cursor for the next page of each list, and whether there is one. A club with more
  // conversations, sends or audit rows than one page can reach the rest.
  inboxMore?: boolean;
  inboxNext?: string | null;
  outboxMore?: boolean;
  outboxNext?: string | null;
  auditMore?: boolean;
  auditNext?: string | null;
};

type Tab = 'optin' | 'connection' | 'inbox' | 'notifications' | 'autoreplies' | 'logs' | 'settings';

export function AutomaticWhatsAppPanel({
  state,
  owner,
  branch,
  ar,
  role,
  mutate,
  automationEnabled = true,
  initialTab = 'connection',
}: {
  state: GymState;
  owner: string;
  branch: string;
  ar: boolean;
  role: string;
  automationEnabled?: boolean;
  initialTab?: Tab;
  mutate: (op: Omit<Operation, 'branch'> & { type: string }) => Promise<boolean>;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [optInFilter, setOptInFilter] = useState('all');
  const [consentLink, setConsentLink] = useState<{id: string; name: string; url: string; qr: string} | null>(null);
  // The batch of consent requests: the members who never answered, in one bounded call. The
  // links are handed out at reception (printed, copied or shown as a QR), never sent over
  // WhatsApp, because a message is exactly what the consent is asking permission for.
  const [consentBatch, setConsentBatch] = useState<{requested: number; waiting: number; remainingToday: number; links: {id: string; name: string; url: string}[]} | null>(null);
  // The endpoint takes 50 links in one call (`BATCH_MAX` in app/api/whatsapp-consent-requests), so the
  // button asks for 50: a club with 200 members collects consent in four presses instead of ten
  // (23 December 2026). A test reads both numbers and fails if they drift apart.
  const CONSENT_BATCH_LIMIT = 50;
  const [consentBatchBusy, setConsentBatchBusy] = useState(false);
  const [consentBatchError, setConsentBatchError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  // The manager's side of the one-tap link: ask the server for it (it mints one the first
  // time and hands back the same one after that), then copy it, show the QR, or revoke it.
  async function openConsentLink(m: {id: string; name: string}) {
    setLinkBusy(true);
    try {
      const r = await fetch(`/api/member-consent-link?memberId=${encodeURIComponent(m.id)}&branch=${encodeURIComponent(branch)}`, {cache: 'no-store'});
      const body = await r.json().catch(() => ({}));
      if (r.ok && typeof body?.url === 'string') setConsentLink({id: m.id, name: m.name, url: body.url, qr: String(body.qr ?? '')});
      else setMessage(t('مقدرتش أعمل اللينك', 'Could not make the link'));
    } catch {
      setMessage(t('مقدرتش أعمل اللينك', 'Could not make the link'));
    } finally {
      setLinkBusy(false);
    }
  }

  async function revokeConsentLink() {
    if (!consentLink) return;
    setLinkBusy(true);
    try {
      const r = await fetch('/api/member-consent-link', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({memberId: consentLink.id, branch, action: 'revoke'}),
      });
      setMessage(r.ok ? t('اللينك اتلغى. تقدر تعمل واحد جديد.', 'The link is revoked. You can make a new one.') : t('مقدرتش ألغي اللينك', 'Could not revoke the link'));
      if (r.ok) setConsentLink(null);
    } catch {
      setMessage(t('مقدرتش ألغي اللينك', 'Could not revoke the link'));
    } finally {
      setLinkBusy(false);
    }
  }
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [watching, setWatching] = useState(false);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [edit, setEdit] = useState<WhatsAppRule | null>(null);
  const [inboxSearch, setInboxSearch] = useState('');
  const [selectedInbox, setSelectedInbox] = useState<InboxItem | null>(null);
  const [messages, setMessages] = useState<InboxMsg[]>([]);
  const [morePages, setMorePages] = useState<{ inbox: string | null; outbox: string | null; audit: string | null }>({ inbox: null, outbox: null, audit: null });
  // The newest page is what opens; this is the cursor for the messages above it, so a long
  // conversation is read from its last message backwards instead of showing its first hundred.
  const [olderMessages, setOlderMessages] = useState<{ more: boolean; before: string | null }>({ more: false, before: null });
  const [replyText, setReplyText] = useState('');
  const t = (a: string, e: string) => (ar ? a : e);
  const { confirm, dialog } = useConfirmDialog();
  const url = '/api/whatsapp?branch=' + encodeURIComponent(branch);
  const headers = { 'Content-Type': 'application/json', 'X-GymOS-Tenant': owner };

  const [handshakeSince, setHandshakeSince] = useState(0);

  // The status poll and the manual refresh both call load(). Without a sequence the slower response
  // wins and the panel shows older connection state than the request that answered last
  // (slow-first-response race, read 2026-12-17). Only the newest request may write.
  const loadSeq = useRef(0);
  async function load() {
    const seq = ++loadSeq.current;
    const r = await fetch(url, { headers, cache: 'no-store' });
    if (!r.ok) throw Error();
    const next: NonNullable<typeof data> = await r.json();
    if (seq !== loadSeq.current) return;
    const active = ['STARTING', 'WAITING_FOR_QR', 'CONNECTING', 'RECONNECTING'].includes(next.wppConnection?.status ?? '');
    setHandshakeSince(previous => active ? (previous || Date.now()) : 0);
    setData(next);
    setMorePages({ inbox: next.inboxNext ?? null, outbox: next.outboxNext ?? null, audit: next.auditNext ?? null });
  }

  async function loadMore(kind: 'inbox' | 'outbox' | 'audit') {
    const cursor = morePages[kind];
    if (!cursor || busy) return;
    setBusy(true);
    try {
      const r = await fetch(`${url}&${kind}Before=${encodeURIComponent(cursor)}`, { headers, cache: 'no-store' });
      if (!r.ok) return;
      const page = (await r.json()) as Data;
      setData(previous => {
        if (!previous) return previous;
        if (kind === 'inbox') return { ...previous, inbox: [...(previous.inbox ?? []), ...(page.inbox ?? [])] };
        if (kind === 'outbox') return { ...previous, outbox: [...previous.outbox, ...page.outbox] };
        return { ...previous, auditLogs: [...(previous.auditLogs ?? []), ...(page.auditLogs ?? [])] };
      });
      setMorePages(previous => ({ ...previous, [kind]: (kind === 'inbox' ? page.inboxNext : kind === 'outbox' ? page.outboxNext : page.auditNext) ?? null }));
    } finally {
      setBusy(false);
    }
  }

  const refresh = useEffectEvent(() => {
    void load().catch(() => setMessage(t('تعذر تحميل إعدادات واتساب', 'Could not load WhatsApp settings')));
  });

  useEffect(() => {
    const init = setTimeout(() => refresh(), 0);
    return () => clearTimeout(init);
  }, [owner, branch]);

  // Auto-poll status/QR while WPPConnect is handshaking, and for a minute after a
  // connect or a status refresh, so a session that is already linked on the phone
  // shows up here without the owner having to scan anything again.
  const wppStatus = data?.wppConnection?.status;
  const wppHasQr = Boolean(data?.wppConnection?.qr_data_url);
  useEffect(() => {
    const handshaking = Boolean(wppStatus && ['STARTING', 'WAITING_FOR_QR', 'CONNECTING', 'RECONNECTING'].includes(wppStatus));
    if (!handshaking && !watching) return;
    // A pairing takes minutes on the server, so refresh fast while it is running
    // and keep watching for the whole handshake window afterwards.
    const id = setInterval(() => refresh(), handshaking ? (wppHasQr ? 5000 : 1200) : 8000);
    const stop = watching ? setTimeout(() => setWatching(false), 600000) : null;
    return () => {
      clearInterval(id);
      if (stop) clearTimeout(stop);
    };
  }, [wppStatus, wppHasQr, watching]);

  function statusWord(status: string | undefined) {
    const words: Record<string, [string, string]> = {
      DISCONNECTED: ['مش متصل', 'Not connected'],
      STARTING: ['بيبدأ الربط مع واتساب…', 'Starting the WhatsApp link…'],
      WAITING_FOR_QR: ['مستني مسح رمز QR', 'Waiting for a QR scan'],
      CONNECTING: ['بيتصل…', 'Connecting…'],
      RECONNECTING: ['بيحاول يتصل تاني…', 'Reconnecting…'],
      CONNECTED: ['متصل', 'Connected'],
      FAILED: ['فشل الاتصال', 'Connection failed'],
    };
    const pair = words[String(status ?? 'DISCONNECTED').toUpperCase()];
    return pair ? t(pair[0], pair[1]) : String(status ?? '');
  }

  // The QR only exists once the session is up on the server, so the page has to
  // say it is working on it instead of showing an empty box, and it has to keep
  // the code alive: WhatsApp codes expire about every 20 seconds.
  const qrWaiting = Boolean(wppStatus && ['STARTING', 'WAITING_FOR_QR', 'CONNECTING', 'RECONNECTING'].includes(String(wppStatus))) && !data?.wppConnection?.qr_data_url;
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const qrExpiresAt = data?.wppConnection?.qr_expires_at ? Date.parse(String(data.wppConnection.qr_expires_at)) : 0;
  // A handshake must never be open-ended: the worker can die mid-connect and leave
  // the row on CONNECTING forever. Time it, and when it overruns say so.
  const handshakeSeconds = handshakeSince ? Math.max(0, Math.floor((nowTick - handshakeSince) / 1000)) : 0;
  const handshakeStuck = handshakeSeconds >= 90;
  const handshakeReason = data?.wppConnection?.last_error
    ? t(`آخر خطأ من الخدمة: ${data.wppConnection.last_error}`, `Last error from the service: ${data.wppConnection.last_error}`)
    : t('الخدمة ماردتش علينا خلال ٩٠ ثانية، فالجلسة عالقة مش بتكمل. اربط تاني لتبدأ جلسة جديدة، أو استخدم رقم الهاتف.', 'The service did not answer within 90 seconds, so the session is stuck. Reconnect to start a fresh one, or use the phone number instead.');

  const qrSecondsLeft = qrExpiresAt ? Math.ceil((qrExpiresAt - nowTick) / 1000) : 0;
  const qrExpired = Boolean(data?.wppConnection?.qr_data_url && qrExpiresAt && nowTick >= qrExpiresAt);
  const qrCountdown = !data?.wppConnection?.qr_data_url
    ? ''
    : qrExpired
      ? t('الكود ده انتهت صلاحيته.', 'This code has expired.')
      : qrExpiresAt
        ? t(`الكود صالح ${qrSecondsLeft} ثانية كمان.`, `Code valid for another ${qrSecondsLeft}s.`)
        : '';
  // Check for a replacement close to expiry; a status read does not generate a code.
  const regeneratedFor = useRef('');
  useEffect(() => {
    if (!qrExpiresAt || !wppHasQr || nowTick < qrExpiresAt - 5000 || wppStatus === 'CONNECTED') return;
    const stamp = `${owner}|${branch}|${qrExpiresAt}`;
    if (regeneratedFor.current === stamp) return;
    regeneratedFor.current = stamp;
    void refresh();
  }, [nowTick, qrExpiresAt, wppHasQr, wppStatus, owner, branch]);

  // A pairing request can come back ok and still never produce a code: the phone
  // is offline, the number is linked elsewhere, or the session fails on the server.
  // The screen must say that in words instead of leaving a raw status on screen.
  const [pairingAskedAt, setPairingAskedAt] = useState(0);
  useEffect(() => {
    if (!pairingAskedAt) return;
    const id = setTimeout(() => {
      const status = String(data?.wppConnection?.status ?? '').toUpperCase();
      const code = data?.wppConnection?.pairing_code;
      if (code || status === 'CONNECTED') return;
      const why = data?.wppConnection?.last_error
        ? t(`واتساب رفض طلب الربط: ${data.wppConnection.last_error}`, `WhatsApp refused the link request: ${data.wppConnection.last_error}`)
        : t('واتساب ماردش بكود الربط. اتأكد إن الموبايل متصل بالإنترنت، أو اربط بمسح رمز QR من «الأجهزة المرتبطة».',
            'WhatsApp did not return a link code. Check that the phone is online, or link by scanning the QR from Linked devices.');
      setMessage(why);
      setPairingAskedAt(0);
    }, Math.max(0, pairingAskedAt + 90000 - Date.now()));
    return () => clearTimeout(id);
  }, [pairingAskedAt, data?.wppConnection?.status, data?.wppConnection?.pairing_code, data?.wppConnection?.last_error]);

  async function send(body: unknown) {
    setBusy(true);
    try {
      const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) {
        throw Error(
          d.error === 'integrationKeyMissing'
            ? t('مفتاح تشفير التكامل غير مهيأ على الخادم.', 'Server integration encryption key missing.')
            : d.error === 'invalidPhone'
              ? t('رقم الواتساب غير صالح. اكتبه مع كود الدولة مثل 2010xxxxxxxx.', 'WhatsApp number is not valid. Include the country code, e.g. 2010xxxxxxxx.')
            : d.error === 'postgresRequiredForWppConnect'
              ? t('يتطلب WPPConnect قاعدة بيانات PostgreSQL.', 'WPPConnect requires PostgreSQL backend.')
              : t('تعذر تنفيذ الطلب؛ راجع الحقول وحالة الاتصال.', 'Request failed; check fields and connection.')
        );
      }
      setMessage((body as {action?: string}).action === 'wpp.connect'
        ? t('طلب الربط اتبعت. الكود هيظهر هنا لو بقى جاهز.', 'Link request submitted. The code will appear here if it becomes available.')
        : t('تم تنفيذ الطلب', 'Request completed'));
      await load();
      return d;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Error');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function openConversation(conv: InboxItem) {
    // Opening is reading: the server clears the row, and the list on screen clears with
    // it instead of showing what was waiting until the whole panel is reloaded.
    setSelectedInbox({...conv, unread_count: 0});
    setData(previous => previous ? {...previous, inbox: clearInboxUnread(previous.inbox ?? [], conv.id)} : previous);
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ action: 'inbox.messages', inboxId: conv.id }) });
    if (res.ok) {
      const d = (await res.json()) as { messages?: InboxMsg[]; more?: boolean; before?: string | null };
      setMessages(d.messages ?? []);
      setOlderMessages({ more: d.more ?? false, before: d.before ?? null });
    }
  }

  async function loadOlderMessages() {
    if (!selectedInbox || !olderMessages.before || busy) return;
    setBusy(true);
    try {
      const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ action: 'inbox.messages', inboxId: selectedInbox.id, before: olderMessages.before }) });
      if (!res.ok) return;
      const d = (await res.json()) as { messages?: InboxMsg[]; more?: boolean; before?: string | null };
      setMessages(previous => [...(d.messages ?? []), ...previous]);
      setOlderMessages({ more: d.more ?? false, before: d.before ?? null });
    } finally {
      setBusy(false);
    }
  }

  if (!['owner', 'manager'].includes(role)) return <p>{t('للمالك والمدير فقط', 'Owners and managers only')}</p>;

  const activeProvider = data?.wppConnection?.provider ?? 'meta';
  const wpp = data?.wppConnection;
  const filteredInbox = (data?.inbox ?? []).filter((c) => {
    const q = inboxSearch.trim().toLowerCase();
    if (!q) return true;
    return c.display_phone.toLowerCase().includes(q) || c.contact_name.toLowerCase().includes(q);
  });

  // Automated WhatsApp (templates + auto-replies) is a plan feature. Every tab stays
  // visible; the automation tabs explain the upgrade instead of running.
  const tabs: [Tab, string][] = [
    // Member consent is not a paid feature and not a messaging feature: it is the legal precondition
    // for any WhatsApp message, so it sits on its own tab and is visible to every club whatever its
    // plan. The automation around it stays behind the plan flag.
    ['optin', t('موافقات الأعضاء', 'Member opt-in')],
    ['connection', t('الاتصال', 'Connection')],
    ['inbox', t('المحادثات', 'Inbox')],
    ['notifications', t('الإشعارات', 'Notifications')],
    ['autoreplies', t('الردود التلقائية', 'Auto-replies')],
    ['logs', t('سجل الرسائل', 'Message log')],
    ['settings', t('الإعدادات', 'Settings')],
  ];

  async function requestConsentBatch() {
    setConsentBatchBusy(true); setConsentBatchError('');
    try {
      const r = await fetch('/api/whatsapp-consent-requests', {method: 'POST', headers: {'content-type': 'application/json'}, cache: 'no-store', body: JSON.stringify({branch, limit: CONSENT_BATCH_LIMIT})});
      const data = await r.json();
      if (!r.ok) throw new Error(String(data?.error ?? 'failed'));
      setConsentBatch(data);
    } catch (error) {
      setConsentBatchError(String(error instanceof Error ? error.message : error));
    } finally {
      setConsentBatchBusy(false);
    }
  }

  return (
    <section className="feature-panel">
      <h1>{t('واتساب النادي', 'Club WhatsApp')}</h1>
      {!automationEnabled && (
        <p className="operation-notice">
          {t('الرسائل التلقائية (الإشعارات والردود) مش ضمن باقة النادي الحالية. المحادثات اليدوية والقوالب شغالة زي ما هي.', 'Automated messages (notifications and auto-replies) are not included in the club\'s current plan. Manual chats and templates keep working.')}{' '}
          <a href="/clubs">{t('ترقية الباقة', 'Upgrade plan')}</a>
        </p>
      )}
      {message && <p role="status" className="operation-notice">{message}</p>}

      <nav className="tabs standalone" aria-label={t('أقسام واتساب', 'WhatsApp sections')}>
        {tabs.map(([id, label]) => (
          <button key={id} type="button" data-testid={'tab-' + id} className={tab === id ? 'selected' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'optin' && (
        <>
          <section className="card">
            <h2>{t('موافقات الأعضاء', 'Member opt-in')}</h2>
            {(() => {
              const groups = optInGroups(state, branch);
              const { agreed, staffYes, staffNo, refused, never: neverAsked, live } = groups;
              const shown = optInShown(groups, optInFilter as OptInFilter);
              return (
                <>
                  <p role="status" className="preference-note">
                    {t(
                      `من ${live.length} عضو: ${agreed.length} وافق العضو نفسه · ${staffYes.length} موافقة سجّلها النادي · ${staffNo.length} رفض سجّله النادي · ${refused.length} رفض العضو نفسه · ${neverAsked.length} لم يُسأل بعد. الرسائل التلقائية لا تذهب إلا لمن قال نعم؛ العضو الذي لم يرد لا يُعتبر موافقًا.`,
                      `Of ${live.length} members: ${agreed.length} agreed by the member · ${staffYes.length} yes recorded by staff · ${staffNo.length} no recorded by staff · ${refused.length} refused by the member · ${neverAsked.length} not asked yet. Automated messages only go to a yes; a member who never answered is not counted as one.`,
                    )}
                  </p>
                  <div className="consent-batch">
                    <ConfirmButton question={t('تجهيز طلب موافقة لـ'+(neverAsked[0]?.name??'')+(Math.min(CONSENT_BATCH_LIMIT,neverAsked.length)>1?' و'+(Math.min(CONSENT_BATCH_LIMIT,neverAsked.length)-1)+' غيرهم':'')+'؟','Prepare consent requests for '+(neverAsked[0]?.name??'')+(Math.min(CONSENT_BATCH_LIMIT,neverAsked.length)>1?' and '+(Math.min(CONSENT_BATCH_LIMIT,neverAsked.length)-1)+' more':'')+'?')} detail={t('بيتجهز لينك موقّع لكل عضو، وبيتحسب من حد الطلبات النهارده. مفيش رسالة واتساب بتتبعت من الزرار ده.','A signed link is prepared for each member and it counts against today request limit. No WhatsApp message is sent by this button.')} confirmLabel={t('جهّز الطلبات','Prepare the requests')}  type="button" className="button secondary" disabled={consentBatchBusy || !neverAsked.length} onConfirm={() => void requestConsentBatch()}>
                      {consentBatchBusy ? t('جارٍ التحضير…', 'Preparing…') : t(`ابعت طلب الموافقة (${Math.min(CONSENT_BATCH_LIMIT, neverAsked.length)})`, `Send consent requests (${Math.min(CONSENT_BATCH_LIMIT, neverAsked.length)})`)}
                    </ConfirmButton>
                    <p className="small">{t('الطلب بيطلع لينكات موقّعة لللي لسه مردّش، بيتسلّموا في الاستقبال أو على الشاشة — مش رسالة واتساب، لأن الرسالة نفسها هي اللي بناخد إذن عليها.', 'The batch produces signed links for the members who have not answered, to hand over at reception — not a WhatsApp message, since the message is what the consent is for.')}</p>
                    {consentBatchError && <p className="operation-notice" role="alert">{t(`تعذر تجهيز الطلبات: ${consentBatchError}`, `Could not prepare the requests: ${consentBatchError}`)}</p>}
                    {consentBatch && (
                      <div className="consent-batch-list">
                        <p role="status">{t(`اتجهّز ${consentBatch.requested} لينك · باقي النهارده ${consentBatch.remainingToday} · لسه مردّش ${consentBatch.waiting}`, `${consentBatch.requested} links ready · ${consentBatch.remainingToday} left today · ${consentBatch.waiting} have not answered`)}</p>
                        <ul>{consentBatch.links.map((l) => <li key={l.id}><b>{l.name}</b><code dir="ltr">{l.url}</code></li>)}</ul>
                      </div>
                    )}
                  </div>
                  <label>{t('اعرض', 'Show')}
                    <select aria-label={t('تصفية الأعضاء حسب الموافقة', 'Filter members by opt-in')} value={optInFilter} onChange={(e) => setOptInFilter(e.target.value)}>
                      <option value="all">{t(`الكل (${live.length})`, `All (${live.length})`)}</option>
                      <option value="agreed">{t(`وافق العضو (${agreed.length})`, `Agreed by the member (${agreed.length})`)}</option>
                      <option value="staffYes">{t(`موافقة سجّلها النادي (${staffYes.length})`, `Yes recorded by staff (${staffYes.length})`)}</option>
                      <option value="staffNo">{t(`رفض سجّله النادي (${staffNo.length})`, `No recorded by staff (${staffNo.length})`)}</option>
                      <option value="refused">{t(`رفض العضو (${refused.length})`, `Refused by the member (${refused.length})`)}</option>
                      <option value="never">{t(`لم يُسأل (${neverAsked.length})`, `Not asked (${neverAsked.length})`)}</option>
                    </select>
                  </label>
                  {shown.map((m) => (
                    <div className="optin-entry" key={m.id}>
                    <label className="preference-row optin-row">
                <span>{m.name} · <bdi>{m.phone}</bdi></span>
                <select aria-label={t('لغة رسائل العضو', 'Member message language')} value={m.waLang ?? ''} disabled={busy} onChange={(e) => void mutate({ type: 'member.whatsapp.lang', id: m.id, lang: e.target.value || 'ar' })}>
                  <option value="">{t('حسب لغة الواجهة', 'Follow interface language')}</option>
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
                <input type="checkbox" checked={m.whatsapp?.enabled ?? false} disabled={busy} onChange={(e) => void mutate({ type: 'member.whatsapp.consent', id: m.id, enabled: e.target.checked })} />
                {m.whatsapp?.at && (
                  <small className="member-whatsapp-audit">
                    {optInStateOf(m) === 'agreed'
                      ? t('قال نعم', 'said yes')
                      : optInStateOf(m) === 'refused'
                        ? t('قال لا', 'said no')
                        : optInStateOf(m) === 'staffYes'
                          ? t('نعم سجّلها النادي', 'yes recorded by staff')
                          : t('لا سجّلها النادي', 'no recorded by staff')}
                    {' · '}
                    <bdi dir="ltr">{displayDate(m.whatsapp.at.slice(0, 10))}</bdi>
                  </small>
                )}
                {!m.whatsapp && <small className="member-whatsapp-audit">{t('لم يُسأل بعد', 'not asked yet')}</small>}
              </label>
              <button type="button" className="secondary optin-link-button" disabled={linkBusy} onClick={() => void openConsentLink(m)}>
                {t('لينك موافقة', 'Consent link')}
              </button>
                    </div>
                  ))}
                  {consentLink && (
                    <div className="consent-link-card">
                      <h3>{t(`لينك موافقة ${consentLink.name}`, `${consentLink.name}: consent link`)}</h3>
                      <p role="note" className="preference-note">
                        {t(
                          'افتح اللينك على جهاز العضو، أو خليه يمسح الكود. الضغطة بتتسجل باسم العضو نفسه، وأي لينك قديم بيبطّل لما تعمل واحد جديد.',
                          "Open the link on the member's own device, or let them scan the code. The tap is recorded as the member's own answer, and an older link stops working when you issue a new one."
                        )}
                      </p>
                      <p className="consent-link-url"><bdi dir="ltr">{consentLink.url}</bdi></p>
                      {consentLink.qr && <img src={consentLink.qr} alt={t('كود QR للينك الموافقة', 'QR code for the consent link')} width={168} height={168} />}
                      <div className="consent-link-actions">
                        <button type="button" className="secondary" onClick={() => void navigator.clipboard?.writeText(consentLink.url)}>
                          {t('انسخ اللينك', 'Copy the link')}
                        </button>
                        <button type="button" className="secondary danger" disabled={linkBusy} onClick={() => void revokeConsentLink()}>
                          {t('إلغاء اللينك', 'Revoke the link')}
                        </button>
                        <button type="button" className="secondary" onClick={() => setConsentLink(null)}>
                          {t('إغلاق', 'Close')}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </section>
        </>
      )}
      {tab === 'connection' && (
        <>
          {(activeProvider === 'wppconnect' || activeProvider === 'waha') && (
            <section className="card">
              <h2>{activeProvider === 'waha' ? t('ربط واتساب عبر QR Code (WAHA)', 'Connect WhatsApp via QR Code (WAHA)') : t('ربط واتساب عبر QR Code (WPPConnect)', 'Connect WhatsApp via QR Code (WPPConnect)')}</h2>
              <p>
                {t('الحالة الحالية:', 'Status:')}{' '}
                <b>{statusWord(wpp?.status)}</b>
                {wpp?.connected_phone && <> · <bdi>{wpp.connected_phone}</bdi></>}
              </p>
              {wpp?.last_connected_at && (
                <p className="small muted">{t('آخر اتصال:', 'Last connected:')} <bdi dir="ltr">{displayDateTime(wpp.last_connected_at, ar)}</bdi></p>
              )}
              {wpp?.last_error && (
                <p role="alert" className="operation-notice">{t('آخر خطأ:', 'Last error:')} {wpp.last_error}</p>
              )}
              {qrWaiting && (
                <div className="operation-notice" role="status" style={{ margin: '12px 0' }}>
                  <b>{handshakeStuck ? t('الجلسة عالقة', 'The session is stuck') : t('بنجهّز الكود…', 'Preparing the code…')}</b>{' '}
                  {handshakeStuck
                    ? handshakeReason
                    : t('واتساب بيبدأ جلسة جديدة، وده بياخد من ثواني لأقل من دقيقة. الصفحة بتحدّث نفسها لوحدها.', 'WhatsApp is starting a new session; that takes seconds to under a minute. This page updates itself.')}
                  {handshakeSince > 0 && (
                    <> {' '}<span className="small muted">({t(`منذ ${handshakeSeconds} ثانية`, `${handshakeSeconds}s so far`)})</span></>
                  )}
                  {handshakeStuck && (
                    <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <ConfirmButton question={t('تحاول الربط تاني؟', 'Try linking again?')} detail={t('طلب ربط جديد بيتفتح، والكود القديم بيتلغي.', 'A new link request opens and the old code stops working.')} confirmLabel={t('حاول الربط تاني', 'Retry linking')}
                        type="button"
                        className="button secondary"
                        disabled={busy}
                       onConfirm={() => {
                          setHandshakeSince(Date.now());
                          setWatching(true);
                          void send({ action: 'wpp.connect' });
                        }}>
                        {t('حاول الربط تاني', 'Retry linking')}
                      </ConfirmButton>
                    </div>
                  )}
                </div>
              )}
              {wpp?.qr_data_url && (
                <div style={{ margin: '12px 0' }}>
                  <p>{t('امسح رمز QR من تطبيق واتساب على هاتفك (الأجهزة المرتبطة):', 'Scan this QR code from WhatsApp → Linked Devices:')}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {!qrExpired && <img src={wpp.qr_data_url} alt="WhatsApp QR" style={{ width: 220, height: 220, borderRadius: 12, border: '1px solid var(--line)' }} />}
                  <p className="small muted" role="status">{qrCountdown}</p>
                  {qrExpired && (
                    <ConfirmButton question={t('تطلب كود جديد؟', 'Request a new code?')} detail={t('الكود القديم بيتلغي، وكود جديد بيظهر هنا.', 'The old code stops working and a new one appears here.')} confirmLabel={t('اطلب كود جديد', 'Request a new code')}  type="button" className="button secondary" disabled={busy} onConfirm={() => { setWatching(true); void send({ action: 'wpp.connect' }); }}>
                      {t('اطلب كود جديد', 'Request a new code')}
                    </ConfirmButton>
                  )}
                </div>
              )}
              {wpp?.status !== 'CONNECTED' && wpp?.pairing_code && (
                <div role="status" style={{ margin: '12px 0' }}>
                  <p>{t('اكتب هذا الكود في واتساب خلال دقيقتين:', 'Type this code in WhatsApp within two minutes:')}</p>
                  <p style={{ fontSize: 32, fontWeight: 700, letterSpacing: 4, direction: 'ltr', margin: '6px 0' }}><bdi>{wpp.pairing_code}</bdi></p>
                  <p className="small muted">{t('واتساب ← الأجهزة المرتبطة ← ربط جهاز ← «الربط باستخدام رقم الهاتف بدلًا من ذلك» ← اكتب الكود.', 'WhatsApp → Linked devices → Link a device → "Link with phone number instead" → enter the code.')}</p>
                </div>
              )}
              {wpp?.status !== 'CONNECTED' && (
                <form
                  style={{ margin: '12px 0' }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    setWatching(true);
                    setPairingAskedAt(Date.now());
                    setMessage(t('بنطلب كود من واتساب… استنى لحد ٩٠ ثانية.', 'Asking WhatsApp for a code… this can take up to 90 seconds.'));
                    void send({ action: 'wpp.connect', phone: String(f.get('pairphone') ?? '') });
                  }}
                >
                  <b>{t('الربط برقم الهاتف (بدون QR)', 'Link with phone number (no QR)')}</b>
                  <p className="small muted">{t('استخدمه لو بتفتح التطبيق على نفس الموبايل اللي عليه واتساب. اكتب رقم واتساب المراد ربطه، اضغط «طلب الكود»، ثم اكتب الكود الظاهر هنا في واتساب.', 'Use this when the manager app runs on the same phone as WhatsApp. Enter the WhatsApp number to link, press "Get code", then type the code shown here into WhatsApp.')}</p>
                  <label>
                    {t('رقم واتساب (مع كود الدولة)', 'WhatsApp number (with country code)')}
                    <input name="pairphone" type="tel" inputMode="tel" required placeholder="2010xxxxxxxx" autoComplete="off" defaultValue={wpp?.pairing_phone ?? ''} />
                  </label>
                  <button type="submit" className="button secondary" disabled={busy}>{t('طلب الكود', 'Get code')}</button>
                  <ol className="small muted">
                    <li>{t('افتح واتساب على هذا الموبايل ← الأجهزة المرتبطة.', 'Open WhatsApp on this phone → Linked devices.')}</li>
                    <li>{t('اضغط «ربط جهاز» ثم «الربط باستخدام رقم الهاتف بدلًا من ذلك».', 'Tap "Link a device", then "Link with phone number instead".')}</li>
                    <li>{t('اكتب الكود المكوّن من 8 خانات الذي يظهر هنا (يحتاج بضع ثوانٍ).', 'Type the 8-character code shown here (it takes a few seconds to appear).')}</li>
                  </ol>
                </form>
              )}
              {wpp?.status === 'CONNECTED' && (
                <p className="small muted">
                  {t(
                    'الرقم مربوط. لو الموبايل بيظهر مربوط والمكان ده لأ، اضغط «تحديث الحالة» بدل ما تربط من جديد.',
                    'The number is linked. If your phone shows it linked but this page does not, press "Refresh status" instead of linking again.',
                  )}
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                {wpp?.status !== 'CONNECTED' && (
                  <ConfirmButton question={t('تربط رقم واتساب للنادي؟', 'Link a WhatsApp number for the club?')} detail={t('جلسة واتساب جديدة بتتفتح على جهاز النادي.', 'A new WhatsApp session opens on the club device.')} confirmLabel={t('ربط الرقم', 'Connect the number')}
                    type="button"
                    className="button primary"
                    disabled={busy}
                   onConfirm={() => {
                      setWatching(true);
                      void send({ action: 'wpp.connect' });
                    }}>
                    {t('ربط رقم واتساب', 'Connect WhatsApp number')}
                  </ConfirmButton>
                )}
                <ConfirmButton question={t('تحدّث حالة الربط؟', 'Refresh the link status?')} detail={t('بنقرأ الحالة من واتساب من غير ما تربط من جديد.', 'Reads the state from WhatsApp without linking again.')} confirmLabel={t('تحديث الحالة', 'Refresh status')}
                  type="button"
                  className="button secondary"
                  disabled={busy}
                 onConfirm={() => {
                    setWatching(true);
                    void send({ action: 'wpp.refresh' });
                  }}>
                  {t('تحديث الحالة', 'Refresh status')}
                </ConfirmButton>
                <ConfirmButton question={t('تفصل جلسة واتساب؟', 'Disconnect the WhatsApp session?')} detail={t('الإرسال من رقم النادي بيقف لحد ما تربط تاني.', 'Sending from the club number stops until it is linked again.')} irreversible confirmLabel={t('فصل الجلسة', 'Disconnect session')}  type="button" className="button secondary" disabled={busy || wpp?.status === 'DISCONNECTED'} onConfirm={() => void send({ action: 'wpp.disconnect' })}>
                  {t('فصل الجلسة', 'Disconnect session')}
                </ConfirmButton>
              </div>
              {wpp?.status === 'CONNECTED' && (
                <form
                  style={{ marginTop: 14 }}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    if (await send({ action: 'wpp.test', phone: f.get('phone'), text: f.get('text') })) form.reset();
                  }}
                >
                  <h3>{t('إرسال رسالة اختبار', 'Send test message')}</h3>
                  <label>{t('رقم الهاتف (مع رمز الدولة)', 'Phone (+country code)')}<input name="phone" dir="ltr" placeholder="+2010..." required /></label>
                  <label>{t('نص الرسالة', 'Message')}<input name="text" maxLength={500} required /></label>
                  <button className="button secondary" disabled={busy}>{t('إرسال اختبار', 'Send test')}</button>
                </form>
              )}
            </section>
          )}

          {activeProvider === 'meta' && (
            <section className="card">
              <h2>{t('ربط رقم الفرع (Meta Cloud API)', 'Connect branch sender (Meta Cloud API)')}</h2>
              <p>{data?.connection ? t('متصل بمعرّف رقم: ', 'Connected phone ID: ') + data.connection.phone_id : t('غير متصل', 'Not connected')}</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  if (await send({ action: 'connect', phoneId: f.get('phoneId'), apiVersion: f.get('apiVersion'), token: f.get('token') })) form.reset();
                }}
              >
                <label>Phone number ID<input name="phoneId" pattern="[0-9]{5,30}" defaultValue={data?.connection?.phone_id} required /></label>
                <label>Graph API version<input name="apiVersion" placeholder="vXX.0" pattern="v[0-9]{2}\.0" defaultValue={data?.connection?.api_version} required /></label>
                <label>{t('رمز الوصول — يُخزن مشفرًا ولا يُعاد عرضه', 'Access token — encrypted')}<input name="token" type="password" autoComplete="off" required minLength={20} /></label>
                <button className="button primary" disabled={busy || !data?.encryptionReady}>{t('حفظ الربط', 'Save connection')}</button>
              </form>
              <button className="text-button" disabled={busy || !data?.connection} onClick={async () => { if (await confirm({ title: t('فصل الرقم وإلغاء الرسائل المعلقة؟', 'Disconnect sender and cancel pending messages?') })) void send({ action: 'disconnect' }); }}>
                {t('فصل الرقم', 'Disconnect sender')}
              </button>
            </section>
          )}
        </>
      )}

      {tab === 'inbox' && (
        <section className="card">
          <h2>{t('صندوق المحادثات', 'Club Inbox')}</h2>
          <input type="search" aria-label={t('بحث في صندوق المحادثات','Search the club inbox')} value={inboxSearch} onChange={(e) => setInboxSearch(e.target.value)} placeholder={t('بحث بالاسم أو الهاتف…', 'Search name or phone...')} />
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1fr) 2fr', gap: 12, marginTop: 12 }}>
            <div>
              {!filteredInbox.length && <p className="muted">{t('لا توجد محادثات بعد.', 'No conversations yet.')}</p>}
              {filteredInbox.map((c) => (
                <button key={c.id} type="button" className={selectedInbox?.id === c.id ? 'button primary' : 'button secondary'} style={{ width: '100%', justifyContent: 'space-between', marginBottom: 6 }} onClick={() => void openConversation(c)}>
                  <span>
                    <span>{c.contact_name || c.display_phone}</span>
                    {c.intent && c.intent !== 'other' && <small className="muted"> · {intentLabel(c.intent, ar)}</small>}
                    {c.needs_human && <small title={t('رسالة محتاجة موظف', 'A message here needs a person')}> · {t('محتاج موظف', 'staff')}</small>}
                  </span>
                  {c.unread_count > 0 && <small>({c.unread_count})</small>}
                </button>
              ))}
              {morePages.inbox && (
                <button type="button" className="text-button" disabled={busy} onClick={() => void loadMore('inbox')}>
                  {t('محادثات أقدم', 'Older conversations')}
                </button>
              )}
            </div>
            <div>
              {selectedInbox ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <b>{selectedInbox.contact_name || selectedInbox.display_phone}</b>
                    {selectedInbox.member_id && <small>{t('مربوط بملف عضو', 'Linked member')}</small>}
                  </div>
                  <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginBottom: 8 }}>
                    {olderMessages.more && (
                      <button type="button" className="text-button" disabled={busy} onClick={() => void loadOlderMessages()}>
                        {t('رسائل أقدم', 'Older messages')}
                      </button>
                    )}
                    {messages.map((m) => (
                      <p key={m.id} style={{ textAlign: m.direction === 'outbound' ? 'end' : 'start', margin: '6px 0' }}>
                        <span>{m.body}</span>
                        <br />
                        <small className="muted">{statusLabel(m.status,ar)}</small>
                      </p>
                    ))}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!replyText.trim()) return;
                      if (await send({ action: 'inbox.reply', inboxId: selectedInbox.id, text: replyText })) {
                        setReplyText('');
                        await openConversation(selectedInbox);
                      }
                    }}
                  >
                    <input aria-label={t('نص الرد','Reply text')} value={replyText} onChange={(e) => setReplyText(e.target.value)} maxLength={2000} placeholder={t('اكتب رداً…', 'Write a reply...')} />
                    <button className="button primary" disabled={busy || !replyText.trim()}>{t('إرسال رد', 'Send reply')}</button>
                  </form>
                </>
              ) : (
                <p className="muted">{t('اختر محادثة لعرضها.', 'Select a conversation.')}</p>
              )}
            </div>
          </div>
        </section>
      )}

      {(tab === 'notifications' || tab === 'autoreplies') && !automationEnabled && (
        <section className="card">
          <h2>{t('الرسائل التلقائية مش ضمن الباقة','Automated messages are not in your plan')}</h2>
          <p>{t('تقدر تعلي الباقة وتشغّل الإشعارات والردود التلقائية على واتساب. المحادثات اليدوية والقوالب شغالة زي ما هي.','Upgrade your plan to turn on automated WhatsApp notifications and auto-replies. Manual chats and templates keep working.')}</p>
          <a className="button primary" href="/clubs">{t('ترقية الباقة','Upgrade plan')}</a>
        </section>
      )}
      {tab === 'notifications' && automationEnabled && (
        <>
          <section className="card">
            <h2>{t('القواعد والمناسبات', 'Rules & occasions')}</h2>
            <p className="small muted">{t('المتغيرات المدعومة: {name}، {gym}، {branch}، {expires}، {balance}، {date}، {occasion}.', 'Variables: {name}, {gym}, {branch}, {expires}, {balance}, {date}, {occasion}.')}</p>
            <form
              key={edit?.id ?? 'new'}
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = new FormData(form);
                const rule = {
                  ...(edit ?? {}),
                  name: String(f.get('name')),
                  kind: f.get('kind'),
                  template: String(f.get('template')),
                  language: f.get('language'),
                  offset: Number(f.get('offset')),
                  time: String(f.get('time')),
                  enabled: f.get('enabled') === 'on',
                  parameters: String(f.get('parameters')).split('\n').map((x) => x.trim()).filter(Boolean),
                  ...(f.get('messageText') ? { messageText: String(f.get('messageText')) } : {}),
                  ...(f.get('date') ? { date: String(f.get('date')) } : {}),
                };
                if (await send({ action: 'rule', rule })) {
                  setEdit(null);
                  form.reset();
                }
              }}
            >
              <label>{t('اسم القاعدة', 'Rule name')}<input name="name" defaultValue={edit?.name} maxLength={100} required /></label>
              <label>{t('الحدث', 'Trigger')}<select name="kind" defaultValue={edit?.kind ?? 'welcome'}>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label[ar ? 0 : 1]}</option>)}</select></label>
              <label>{t('أيام الغياب / قبل الانتهاء', 'Gap / offset days')}<input name="offset" type="number" min={1} max={90} defaultValue={edit?.offset ?? 7} required /></label>
              <label>{t('وقت الإرسال', 'Send time')}<input name="time" type="time" defaultValue={edit?.time ?? '09:00'} required /></label>
              <label>{t('تاريخ المناسبة فقط', 'Occasion date')}<DateField ar={ar} name="date" defaultValue={edit?.date} /></label>
              <label>{t('اسم قالب Meta', 'Meta template name')}<input name="template" pattern="[a-z0-9_]+" defaultValue={edit?.template ?? 'club_notice'} required /></label>
              <label>{t('لغة القالب', 'Language')}<select name="language" defaultValue={edit?.language ?? 'ar'}>{['ar', 'en', 'en_US', 'en_GB'].map((x) => <option key={x}>{x}</option>)}</select></label>
              <label>{t('متغيرات Meta (سطر لكل متغير)', 'Meta parameters')}<textarea name="parameters" defaultValue={edit?.parameters.join('\n') ?? '{name}\n{gym}'} maxLength={5000} /></label>
              <label>{t('نص رسالة WPPConnect (اختياري)', 'WPPConnect message text (optional)')}<textarea name="messageText" defaultValue={edit?.messageText ?? ''} maxLength={2000} placeholder={t('أهلاً {name} في {gym}، اشتراكك ينتهي في {expires}', 'Hi {name} at {gym}, membership expires {expires}')} /></label>
              <label><input name="enabled" type="checkbox" defaultChecked={edit?.enabled ?? false} />{t('تفعيل القاعدة', 'Enable rule')}</label>
              <button className="button primary" disabled={busy}>{t('حفظ القاعدة', 'Save rule')}</button>
            </form>
            {data?.rules.map((r) => (
              <div className="preference-row" key={r.id}>
                <span>{r.name} · {r.enabled ? t('مفعلة', 'Enabled') : t('متوقفة', 'Disabled')}</span>
                <button className="text-button" onClick={() => setEdit(r)}>{t('تعديل', 'Edit')}</button>
              </div>
            ))}
          </section>
          <section className="card">
            <h2>{t('الردود التلقائية على الوارد', 'Automatic replies to incoming messages')}</h2>
            <p role="note" className="preference-note">
              {t(
                'مقفول افتراضيًا: التطبيق لا يرد على أي رسالة واردة. الرسائل تظهر في صندوق الوارد مع تنبيه للموظفين، لكن لا يُرسل رد تلقائي لأي رقم، ولا رسالة ترحيب. افتحه فقط عندما يكون للجيم رقم مخصص للرسائل.',
                'Off by default: the app answers nobody. Incoming messages still arrive in the inbox with a staff alert, but no automatic reply and no welcome message is sent to any number. Turn it on only when the gym has a number dedicated to messages.',
              )}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void mutate({
                  type: 'settings.save',
                  name: state.settings.name,
                  currency: state.settings.currency,
                  whatsappInboundReplies: f.get('inboundReplies') === 'on',
                });
              }}
            >
              <label className="checkbox">
                <input name="inboundReplies" type="checkbox" defaultChecked={state.settings.whatsappInboundReplies === true} disabled={busy} />
                {t('الرد تلقائيًا على الرسائل الواردة', 'Reply automatically to incoming messages')}
              </label>
              <button className="button primary" disabled={busy}>{t('حفظ إعداد الرد على الوارد', 'Save incoming-reply setting')}</button>
            </form>
          </section>
          <section className="card">
            <h2>{t('ساعات الإرسال التلقائي', 'Automated sending hours')}</h2>
            <p role="note" className="preference-note">
              {t(
                'بدون تحديد ساعات، الرسائل التلقائية تُرسل في أي وقت (٢٤ ساعة) وهذا هو الافتراضي. لو حددت ساعات، الرسائل التلقائية خارجها تُحجز وتُرسل أول ما يفتح الوقت، ولا تُلغى. رموز الدخول والرسائل اليدوية لا تتأثر.',
                'With no window set, automated messages go at any hour (24 hours), which is the default. If you set one, automated messages outside it are held and sent as soon as the window opens, never dropped. Login codes and manual sends are not affected.',
              )}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void mutate({
                  type: 'settings.save',
                  name: state.settings.name,
                  currency: state.settings.currency,
                  whatsappQuietHours: { start: Number(f.get('start')), end: Number(f.get('end')) },
                });
              }}
            >
              <label>{t('من الساعة', 'From')}
                <select name="start" defaultValue={String(state.settings.whatsappQuietHours?.start ?? 0)} disabled={busy}>
                  {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
              <label>{t('إلى الساعة', 'To')}
                <select name="end" defaultValue={String(state.settings.whatsappQuietHours?.end ?? 24)} disabled={busy}>
                  {Array.from({ length: 24 }, (_, h) => <option key={h} value={h + 1}>{String(h + 1).padStart(2, '0')}:00</option>)}
                </select>
              </label>
              <button className="button primary" disabled={busy}>{t('حفظ ساعات الإرسال', 'Save sending hours')}</button>
            </form>
          </section>
        </>
      )}

      {tab === 'autoreplies' && automationEnabled && (
        <section className="card">
          <h2>{t('الردود التلقائية (قواعد محلية مجانية)', 'Auto-replies (rule-based)')}</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const rule = {
                name: String(f.get('name')),
                enabled: f.get('enabled') === 'on',
                keywords: String(f.get('keywords')).split(',').map((x) => x.trim()).filter(Boolean),
                replyText: String(f.get('replyText')),
                welcomeText: String(f.get('welcomeText') ?? ''),
                offHoursText: String(f.get('offHoursText') ?? ''),
                startHour: Number(f.get('startHour') || 8),
                endHour: Number(f.get('endHour') || 23),
                handoffToStaff: f.get('handoff') === 'on',
                cooldownMinutes: Number(f.get('cooldown') || 30),
              };
              if (await send({ action: 'autoreply.save', rule })) form.reset();
            }}
          >
            <label>{t('اسم الرد', 'Rule name')}<input name="name" required maxLength={100} /></label>
            <label>{t('الكلمات المفتاحية (مفصولة بفاصلة)', 'Keywords (comma-separated)')}<input name="keywords" placeholder={t('مواعيد, اسعار, اشتراك', 'hours, price, membership')} /></label>
            <label>{t('نص الرد', 'Reply text')}<textarea name="replyText" required maxLength={2000} /></label>
            <label>{t('رسالة الترحيب الأولى (اختياري)', 'First-message welcome (optional)')}<input name="welcomeText" maxLength={500} /></label>
            <label>{t('رسالة خارج ساعات العمل (اختياري)', 'Off-hours message (optional)')}<input name="offHoursText" maxLength={500} /></label>
            <div className="form-row">
              <label>{t('من الساعة', 'Start hour')}<input name="startHour" type="number" min={0} max={23} defaultValue={8} /></label>
              <label>{t('إلى الساعة', 'End hour')}<input name="endHour" type="number" min={0} max={23} defaultValue={23} /></label>
              <label>{t('فترة التهدئة (دقيقة)', 'Cooldown (min)')}<input name="cooldown" type="number" min={1} max={1440} defaultValue={30} /></label>
            </div>
            <label className="checkbox"><input type="checkbox" name="handoff" />{t('تحويل لموظف عند الحاجة', 'Handoff to staff')}</label>
            <label className="checkbox"><input type="checkbox" name="enabled" defaultChecked />{t('تفعيل الرد التلقائي', 'Enable rule')}</label>
            <button className="button primary" disabled={busy}>{t('حفظ الرد التلقائي', 'Save auto-reply')}</button>
          </form>
          {(data?.autoReplies ?? []).map((r) => (
            <div className="preference-row" key={r.id}>
              <span>{r.name} · [{r.keywords.join(', ')}] · {r.enabled ? t('مفعل', 'On') : t('متوقف', 'Off')}</span>
              <ConfirmButton question={t('تحذف الرد التلقائي "' + r.name + '"?', 'Delete the auto-reply "' + r.name + '"?')} detail={t('الرد بيتشال من القايمة، والرسائل الجديدة مش هتاخده.', 'The reply leaves the list and new messages stop getting it.')} irreversible confirmLabel={t('حذف', 'Delete')}  className="text-button" disabled={busy} onConfirm={() => void send({ action: 'autoreply.delete', id: r.id })}>{t('حذف', 'Delete')}</ConfirmButton>
            </div>
          ))}
        </section>
      )}

      {tab === 'logs' && (
        <section className="card">
          <h2>{t('سجل الرسائل', 'Message Log')}</h2>
          <button className="button primary" disabled={busy} onClick={async () => { if (await confirm({ title: t('تشغيل وإرسال الرسائل المستحقة الآن؟', 'Enqueue & run due messages now?') })) void send({ action: 'run' }); }}>
            {t('تشغيل المستحق الآن', 'Run due messages now')}
          </button>
          {data?.outbox.map((j) => (
            <p key={j.id}>{state.members.find((m) => m.id === j.member_id)?.name ?? j.member_id} · {statusLabel(j.status,ar)} · {j.error ?? ''}</p>
          ))}
          {morePages.outbox && (
            <button type="button" className="text-button" disabled={busy} onClick={() => void loadMore('outbox')}>
              {t('رسائل أقدم في السجل', 'Older messages in the log')}
            </button>
          )}
        </section>
      )}

      {tab === 'settings' && (
        <section className="card">
          <h2>{t('إعدادات المزود وحدود الإرسال', 'Provider & Rate Limit Settings')}</h2>
          <p className="small muted">
            {t(
              'تنبيه: WPPConnect تكامل غير رسمي يعتمد على جلسة واتساب ويب على خادم مستقل، ولا يمكن ضمان عدم فرض قيود من واتساب عند الاستخدام المكثف.',
              'Notice: WPPConnect is an unofficial integration running on an independent server; WhatsApp rate/account policies still apply.'
            )}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              await send({ action: 'provider.select', provider: f.get('provider'), dailyLimit: Number(f.get('dailyLimit') || 250) });
            }}
          >
            <label>
              {t('مزود الإرسال لهذا الفرع', 'Branch provider')}
              <select name="provider" defaultValue={activeProvider}>
                <option value="meta">Meta Cloud API (Official)</option>
                <option value="wppconnect">WPPConnect Self-Hosted (QR)</option>
                <option value="waha">WAHA (QR)</option>
                <option value="manual">{t('الإرسال اليدوي فقط', 'Manual only')}</option>
              </select>
            </label>
            <label>
              {t('الحد الأقصى للرسائل اليومية', 'Daily message limit')}
              <input name="dailyLimit" type="number" min={1} max={5000} defaultValue={wpp?.daily_limit ?? 250} />
            </label>
            <button className="button primary" disabled={busy}>{t('حفظ الإعدادات', 'Save settings')}</button>
          </form>
        </section>
      )}

      {dialog}
    </section>
  );
}

export default function WhatsAppPanel(props: Parameters<typeof AutomaticWhatsAppPanel>[0]) {
  // Member consent used to sit inside a collapsed disclosure labelled "advanced integration", so a
  // manager never reached it — and consent is the legal precondition for any message, not an
  // advanced feature. The panel now renders its sections directly, opening on the consent tab, and
  // the manual send panel stays above them.
  if (!['owner', 'manager'].includes(props.role)) return <p>{props.ar ? 'للمالك والمدير فقط' : 'Owners and managers only'}</p>;
  return (
    <>
      <ManualWhatsApp state={props.state} owner={props.owner} branch={props.branch} ar={props.ar} mutate={props.mutate} />
      <AutomaticWhatsAppPanel {...props} initialTab="optin" />
    </>
  );
}
