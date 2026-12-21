// Unread badges and counters, in both apps. Every counter must clear when the thing is
// read, keep that after a reload, never count the reader's own message, and agree with the
// list it opens. These tests exercise the shared rules the screens read from, plus the
// wiring that makes each screen use the rule instead of its own arithmetic.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const community = () => import('../app/lib/community-unread.ts');
const inbox = () => import('../app/lib/inbox-unread.ts');

const BRANCH = 'main';
const OTHER = 'smouha';
const members = new Set(['m1', 'm2']);
const thread = [
  {id: 'a1', member: 'm1', branch: BRANCH, side: 'member', at: '2026-12-14T09:00:00.000Z'},
  {id: 's1', member: 'm1', branch: BRANCH, side: 'staff', at: '2026-12-14T09:30:00.000Z'},
  {id: 'b1', member: 'm2', branch: BRANCH, side: 'member', at: '2026-12-14T10:00:00.000Z'},
];
const bothOpened = {m1: '2026-12-14T08:00:00.000Z', m2: '2026-12-14T09:00:00.000Z'};
const scope = (over = {}) => ({branch: BRANCH, memberIds: members, seen: bothOpened, readIds: [], ...over});

test('a conversation clears the moment it is read', async () => {
  const {threadUnreadCount, unreadThreadCount} = await community();
  assert.equal(threadUnreadCount(thread, scope(), 'm1'), 1);
  assert.equal(unreadThreadCount(thread, scope()), 2);
  const readIt = scope({readIds: ['msg:a1']});
  assert.equal(threadUnreadCount(thread, readIt, 'm1'), 0, 'the thread drops to zero once its message is read');
  assert.equal(unreadThreadCount(thread, readIt), 1, 'and only that thread drops');
});

test('the read marks survive a reload', async () => {
  const {threadUnreadCount, unreadThreadCount} = await community();
  const stored = JSON.parse(JSON.stringify({readIds: ['msg:a1'], seen: bothOpened}));
  const afterReload = scope({readIds: stored.readIds, seen: stored.seen});
  assert.equal(threadUnreadCount(thread, afterReload, 'm1'), 0, 'a reload keeps the thread read');
  const later = [...thread, {id: 'a2', member: 'm1', branch: BRANCH, side: 'member', at: '2026-12-14T11:00:00.000Z'}];
  assert.equal(threadUnreadCount(later, afterReload, 'm1'), 1, 'and a message that arrives after the reload is unread');
  assert.equal(unreadThreadCount(later, afterReload), 2);
});

test('the club side of a conversation is never unread, so a staff reply never raises a badge', async () => {
  const {unreadMessageIds} = await community();
  assert.deepEqual(unreadMessageIds([{id: 's2', member: 'm1', branch: BRANCH, side: 'staff', at: '2026-12-14T12:00:00.000Z'}], scope()), []);
  const ids = unreadMessageIds(thread, scope());
  assert.ok(!ids.includes('s1'), 'the staff message is not in the unread list');
  assert.deepEqual(ids, ['a1', 'b1']);
});

test('the badge, the unread tab and each thread pill are one number, not three', async () => {
  const {unreadMessageIds, unreadThreads, unreadThreadCount, threadUnreadCount} = await community();
  const s = scope();
  const ids = unreadMessageIds(thread, s);
  const threads = unreadThreads(thread, s);
  assert.equal(unreadThreadCount(thread, s), threads.length, 'the badge is the length of the list it opens');
  assert.deepEqual(threads, ['m1', 'm2']);
  assert.equal(threads.reduce((sum, member) => sum + threadUnreadCount(thread, s, member), 0), ids.length, 'the pills add up to the unread messages');
  assert.equal(unreadThreadCount(thread, scope({readIds: ids.map((id) => 'msg:' + id)})), 0, 'reading all of it empties the badge');
});

test('a message that lands while the conversation is open is already read', async () => {
  const {threadUnreadCount} = await community();
  const openedNow = {...bothOpened, m1: '2026-12-14T09:00:00.000Z'};
  assert.equal(threadUnreadCount(thread, scope({seen: openedNow}), 'm1'), 0);
  const newer = [...thread, {id: 'a2', member: 'm1', branch: BRANCH, side: 'member', at: '2026-12-14T09:00:00.001Z'}];
  assert.equal(threadUnreadCount(newer, scope({seen: openedNow}), 'm1'), 1, 'a later one still counts');
});

test('a conversation nobody has opened stays quiet instead of counting its history', async () => {
  const {threadUnreadCount, unreadThreadCount} = await community();
  assert.equal(threadUnreadCount(thread, scope({seen: {}}), 'm1'), 0);
  assert.equal(unreadThreadCount(thread, scope({seen: {}})), 0);
});

test('another branch or a member outside the club never counts', async () => {
  const {unreadMessageIds} = await community();
  const elsewhere = [
    {id: 'x1', member: 'm1', branch: OTHER, side: 'member', at: '2026-12-14T09:00:00.000Z'},
    {id: 'x2', member: 'gone', branch: BRANCH, side: 'member', at: '2026-12-14T09:00:00.000Z'},
  ];
  assert.deepEqual(unreadMessageIds(elsewhere, scope()), []);
});

test('opening a conversation clears its badge and leaves the other conversations alone', async () => {
  const {clearInboxUnread, inboxUnreadTotal} = await inbox();
  const rows = [
    {id: 'c1', unread_count: 3},
    {id: 'c2', unread_count: 1},
    {id: 'c3', unread_count: 0},
  ];
  assert.equal(inboxUnreadTotal(rows), 4);
  const opened = clearInboxUnread(rows, 'c1');
  assert.equal(opened[0].unread_count, 0);
  assert.equal(opened[1].unread_count, 1, 'another conversation keeps what is waiting for it');
  assert.equal(inboxUnreadTotal(opened), 1);
  assert.equal(rows[0].unread_count, 3, 'the stored row is not mutated in place');
  assert.deepEqual(clearInboxUnread(rows, 'missing'), rows);
});

test('the WhatsApp inbox never counts a message the club sent itself', () => {
  const webhook = read('../app/api/whatsapp/wpp-webhook/route.ts');
  assert.match(webhook, /event === 'onmessage' && payload\.fromMe !== true/, 'the counter only moves for inbound messages');
  const guard = webhook.indexOf("event === 'onmessage' && payload.fromMe !== true");
  const increment = webhook.indexOf('unread_count = gymos.whatsapp_inbox.unread_count + 1');
  assert.ok(guard > 0 && increment > guard, 'the increment sits inside the inbound-only branch');
  assert.equal(webhook.split('unread_count = gymos.whatsapp_inbox.unread_count + 1').length, 2, 'there is exactly one place that raises the count');
});

test('opening a WhatsApp conversation clears the number on screen, not only on the server', () => {
  const panel = read('../app/whatsapp-panel.tsx');
  assert.match(panel, /clearInboxUnread\(/, 'the panel uses the shared clear rule');
  assert.match(panel, /setSelectedInbox\(\{ ?\.\.\.conv, unread_count: 0 ?\}\)|setSelectedInbox\(\{\.\.\.conv, unread_count: 0\}\)/, 'the opened conversation is marked read on screen');
});

test('the member app knows which tab is open, so a message read on the thread stays read', () => {
  const app = read('../app/member/member-app.tsx');
  assert.match(app, /tabRef\.current\s*=\s*tab/, 'the open-tab ref must track the tab');
});

test('reading a conversation in the club app writes the same read list the bell reads', () => {
  const page = read('../app/community-page.tsx');
  assert.match(page, /fetch\('\/api\/notifications\/read'/, 'the conversation read goes to the shared read list');
  assert.match(page, /threadUnreadCount\(/, 'the page counts each conversation with the shared rule');
});

test('the sidebar badge is the same number as the Unread tab it opens', () => {
  const workspace = read('../app/workspace.tsx');
  assert.match(workspace, /unreadThreadCount\(/, 'the sidebar counts with the shared rule');
  assert.doesNotMatch(workspace, /awaitingReplyCount/, 'the old reply-only counter is gone');
});

test('the bell never counts the staff member\'s own reply as a member message', () => {
  const workspace = read('../app/workspace.tsx');
  assert.match(workspace, /filter\(m=>m\.side==='member'/, 'only member messages become bell notices');
});
