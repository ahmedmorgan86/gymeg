import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {
  NOTIFY_WINDOW_MINUTES,
  QUEUE_NOTIFICATION_SQL,
  notificationWindow,
  staffAlertText,
} from '../app/lib/whatsapp-notify.ts';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const routeSource=read('../app/api/whatsapp/wpp-webhook/route.ts');
const moduleSource=read('../app/lib/whatsapp-notify.ts');
const migration=read('../supabase/migrations/20261215170000_whatsapp_staff_notifications.sql');
const cronSource=read('../app/api/cron/whatsapp/route.ts');

test('the alert window is ten minutes and is a pure bucket',()=>{
  assert.equal(NOTIFY_WINDOW_MINUTES,10);
  const at=(iso)=>notificationWindow(Date.parse(iso)).toISOString();
  assert.equal(at('2026-12-15T12:00:00Z'),'2026-12-15T12:00:00.000Z');
  assert.equal(at('2026-12-15T12:09:59Z'),'2026-12-15T12:00:00.000Z');
  assert.equal(at('2026-12-15T12:10:00Z'),'2026-12-15T12:10:00.000Z');
  assert.equal(at('2026-12-15T12:19:59Z'),'2026-12-15T12:10:00.000Z');
  // Same bucket for two messages in a burst: that is what makes a burst one alert.
  assert.equal(at('2026-12-15T12:00:01Z'),at('2026-12-15T12:09:58Z'));
});

test('the alert says a message is waiting and nothing else',()=>{
  const {title,body}=staffAlertText('Morgan Club');
  assert.equal(title,'Morgan Club');
  assert.match(body,/رسالة واتساب جديدة/);
  assert.match(body,/waiting for a reply/);
  // No phone number, no message text, no member name.
  assert.doesNotMatch(body,/\d{6,}/);
  assert.doesNotMatch(body,/\+?\d/);
  assert.equal(staffAlertText('').title,'GymEG');
});

test('queueing is one row per thread per window, enforced by the database',()=>{
  assert.match(QUEUE_NOTIFICATION_SQL,/ON CONFLICT \(owner_id, inbox_id, window_start\) DO NOTHING/);
  assert.match(migration,/UNIQUE \(owner_id, inbox_id, window_start\)/);
  assert.match(migration,/CREATE TABLE IF NOT EXISTS gymos\.whatsapp_staff_notifications/);
  // Content-free by construction: the columns are the queue's own facts, and there is nowhere to
  // put a message, a sender or a phone number.
  const table=migration.slice(migration.indexOf('CREATE TABLE'),migration.indexOf(');',migration.indexOf('CREATE TABLE')));
  const columns=[...table.matchAll(/^\s{2}([a-z_]+)\s/gm)].map((match)=>match[1]);
  assert.deepEqual(columns,['owner_id','id','branch','inbox_id','window_start','created_at','claimed_at','sent_at','attempts','last_error']);
});

test('the table is protected like the rest of the messaging schema',()=>{
  assert.match(migration,/ENABLE ROW LEVEL SECURITY/);
  assert.match(migration,/FORCE ROW LEVEL SECURITY/);
  assert.match(migration,/GRANT SELECT, INSERT, UPDATE, DELETE ON gymos\.whatsapp_staff_notifications TO gymos_app/);
  assert.match(migration,/CREATE POLICY whatsapp_staff_notifications_scope/);
  assert.match(migration,/app\.messaging_worker/);
});

test('the drain claims before it sends, and gives up instead of looping forever',()=>{
  assert.match(moduleSource,/FOR UPDATE SKIP LOCKED/);
  assert.match(moduleSource,/attempts < \$2/);
  assert.match(moduleSource,/MAX_ATTEMPTS = 3/);
  assert.match(moduleSource,/claimed_at < now\(\) - interval '2 minutes'/);
  assert.match(moduleSource,/pushToStaff\(ownerId, row\.branch,/);
  assert.match(moduleSource,/sendCommunityPush\(ownerId, branch, 'staff', null, '\/clubs'/);
  assert.match(moduleSource,/push_not_configured/);
});

test('the webhook queues only for a handoff, and drains after the response',()=>{
  const handoff=routeSource.indexOf('router.handoff');
  // The handoff branch ends where the opt-out branch begins. The alert has to sit inside that
  // window: a plain "somewhere after the handoff" search found the switch-off branch's own alert
  // and still passed with the handoff's call deleted (24 December 2026).
  const nextBranch=routeSource.indexOf("} else if (optedOut) {");
  const queue=routeSource.indexOf('queueStaffNotification(client', handoff);
  const rulePath=routeSource.indexOf('} else if (!optedOut) {');
  assert.ok(handoff>0&&queue>0&&nextBranch>0&&rulePath>0,'all four anchors exist');
  assert.ok(queue>handoff,'the alert is queued in the handoff branch');
  assert.ok(queue<nextBranch,'the alert is queued inside the handoff branch, before the next branch');
  assert.ok(rulePath>queue,'the rule path is the other branch: an answered message does not alert');
  assert.match(routeSource,/after\(\(\) => drainStaffNotifications\(conn\.owner_id\)/);
  // A missing notifications table must never fail the inbound: the queue is savepoint-guarded.
  assert.match(routeSource,/SAVEPOINT router_notify[\s\S]{0,400}ROLLBACK TO SAVEPOINT router_notify/);
  // The alert must not be able to break the inbound: both the queue and the drain are guarded.
  assert.match(routeSource,/catch \{[\s\S]{0,120}drainStaffNotifications/);
});

test('the cron that already runs delivers what a crash left behind',()=>{
  assert.match(cronSource,/ownersWithPendingNotifications\(\)/);
  assert.match(cronSource,/drainStaffNotifications\(ownerId\)/);
  // Inside the scheduled branch, and isolated so an alert cannot affect club sending.
  const scheduled=cronSource.indexOf('if(owner===null){');
  const drain=cronSource.indexOf('drainStaffNotifications(ownerId)');
  assert.ok(scheduled>0&&drain>scheduled,'the drain rides on the existing scheduled run');
  assert.match(cronSource,/catch\{\/\* the inbox counter still stands if this fails \*\/\}/);
});
