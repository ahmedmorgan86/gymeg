// The subscription contract Ahmed set on 17 December 2026, as executable rules.
//
// The lock has three failure modes that are worth a test each: a paid licence that keeps
// working after its end date (the bug this change exists to fix), a suspended club told it
// expired (wrong words for a different state), and the lock leaking into a surface it must
// never reach - his own platform panel, or a gym's door.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {closedCode,subscriptionClosed,daysLeft,licenseState} from '../app/lib/licensing.ts';
import {arabicDate,endedClubMessage,endedOwnerMessage,planLabel,reminderStep} from '../app/lib/licence-reminders.ts';
import {subscriptionLockCopy} from '../app/lib/subscription-copy.ts';

const license=(over={})=>({tenant_id:'t',plan_id:'custom',mode:'monthly',status:'active',starts_at:'2026-01-01T00:00:00.000Z',ends_at:'2026-02-01T00:00:00.000Z',maintenance_until:null,limits:{branches:1,members:10,staff:1},revision:1,...over});
const at='2026-02-05T00:00:00.000Z'; // past the 3-day grace after the 1 Feb term end

test('A paid licence that has run out is closed, not read-only',()=>{
 const expired=license();
 assert.equal(licenseState(expired,Date.parse(at)).writable,false);
 assert.equal(closedCode(expired,Date.parse(at)),'subscriptionEnded');
 assert.equal(subscriptionClosed(expired,Date.parse(at)),true);
 assert.equal(closedCode({...expired,mode:'annual'},Date.parse(at)),'subscriptionEnded');
});

test('A trial that has run out keeps its own code',()=>{
 assert.equal(closedCode(license({mode:'trial'}),Date.parse(at)),'trialExpired');
});

test('A suspended club is a separate state with its own words, and locks whatever the mode',()=>{
 const suspended=license({status:'suspended'});
 assert.equal(closedCode(suspended,Date.parse('2026-01-15T00:00:00.000Z')),'subscriptionSuspended');
 const ended=subscriptionLockCopy('subscriptionEnded',true,'01/02/2026');
 const stopped=subscriptionLockCopy('subscriptionSuspended',true,'');
 assert.notEqual(ended.title,stopped.title);
 assert.notEqual(ended.body,stopped.body);
 assert.match(stopped.body,/موقوف|أوقف/);
 assert.match(ended.body,/انتهى/);
});

test('The lock screen names the end date and says the data is kept',()=>{
 const copy=subscriptionLockCopy('subscriptionEnded',true,'01/02/2026');
 assert.match(copy.body,/01\/02\/2026/);
 assert.match(copy.body,/محفوظة/);
 const en=subscriptionLockCopy('trialExpired',false,'01/02/2026');
 assert.match(en.body,/01\/02\/2026/);
 assert.match(en.body,/retained/);
});

test('Perpetual never locks, and a licence that has not started stays read-only',()=>{
 assert.equal(closedCode(license({mode:'perpetual',ends_at:null}),Date.parse(at)),null);
 assert.equal(closedCode(license({mode:'perpetual',ends_at:'2020-01-01T00:00:00.000Z'}),Date.parse(at)),null);
 assert.equal(closedCode(license({status:'pending',starts_at:null,ends_at:null}),Date.parse(at)),null);
 assert.equal(closedCode(license({starts_at:'2026-03-01T00:00:00.000Z',ends_at:'2026-04-01T00:00:00.000Z'}),Date.parse(at)),null);
 assert.equal(closedCode(null,Date.parse(at)),null);
});

test('Days left counts up to the last day and stops at zero',()=>{
 const now=Date.parse('2026-01-25T00:00:00.000Z');
 assert.equal(daysLeft(license({ends_at:'2026-02-06T00:00:00.000Z'}),now),12);
 assert.equal(daysLeft(license({ends_at:'2026-02-01T00:00:00.000Z'}),now),7);
 assert.equal(daysLeft(license({ends_at:'2026-01-26T00:00:00.000Z'}),now),1);
 assert.equal(daysLeft(license({ends_at:'2026-01-20T00:00:00.000Z'}),now),0);
 assert.equal(daysLeft(license({mode:'perpetual',ends_at:null}),now),null);
 assert.equal(daysLeft(license({ends_at:null}),now),null);
});

test('A trial is warned at seven, three and one days like any other subscription',()=>{
 const trialEnd='2026-01-20';
 assert.equal(reminderStep(trialEnd,'2026-01-13'),7);
 assert.equal(reminderStep(trialEnd,'2026-01-17'),3);
 assert.equal(reminderStep(trialEnd,'2026-01-19'),1);
 assert.equal(reminderStep(trialEnd,'2026-01-15'),null);
});

test('The expiry alert to him is his own wording, with the date in Arabic',()=>{
 assert.equal(arabicDate('2026-12-16'),'16 ديسمبر 2026');
 assert.equal(arabicDate('2027-01-15'),'15 يناير 2027');
 assert.equal(planLabel('trial',null),'تجربة مجانية');
 // The message is Arabic, so a published plan is named the way the Arabic pricing page names it
 // (23 December 2026). An agreement that is not one of the three keeps its own name.
 assert.equal(planLabel('monthly','Standard'),'القياسية');
 assert.equal(planLabel('monthly','Standard 800'),'Standard 800');
 const message=endedOwnerMessage('TEST CLUB 4','تجربة مجانية','2026-12-16');
 const lines=message.split('\n');
 assert.equal(lines[0],'GymEG — اشتراك نادي انتهى');
 assert.equal(lines[1],'النادي: TEST CLUB 4');
 assert.equal(lines[2],'الباقة: تجربة مجانية');
 assert.equal(lines[3],'انتهى في: 16 ديسمبر 2026');
 assert.match(lines[4],/الحساب مقفول/);
 assert.match(lines[5],/لوحة المنصة ← الأندية ← تجديد الاشتراك/);
 assert.ok(!/\d{4}-\d{2}-\d{2}/.test(message),'no raw ISO date reaches his phone');
});

test('The club gets its own message, and it never mentions his platform panel',()=>{
 const message=endedClubMessage('TEST CLUB 4','تجربة مجانية','2026-12-16');
 assert.equal(message.split('\n')[0],'GymEG — اشتراك ناديك انتهى');
 assert.match(message,/انتهى في: 16 ديسمبر 2026/);
 assert.match(message,/بياناتك كلها محفوظة/);
 assert.match(message,/صفحة الاشتراك في حساب النادي/);
 assert.ok(!message.includes('لوحة المنصة'),'the panel is his screen, not theirs');
 assert.ok(!message.includes('/platform'));
});

test('The lock is enforced on the server context and never reaches his panel or a gym door',()=>{
 const context=readFileSync(new URL('../app/lib/server-workspace.ts',import.meta.url),'utf8');
 assert.match(context,/closedCode\(club\.license\)/);
 const commercial=readFileSync(new URL('../app/api/commercial/route.ts',import.meta.url),'utf8');
 assert.ok(!/\bcontext\(/.test(commercial),'the platform panel must not pass through the club lock');
 for(const file of ['app/api/adms/[token]/iclock/cdata/route.ts','app/api/adms/[token]/iclock/devicecmd/route.ts']){
  const source=readFileSync(new URL(`../${file}`,import.meta.url),'utf8');
  assert.ok(!/closedCode|context\(/.test(source),`the door gateway must stay outside the lock: ${file}`);
 }
});

test('A lock that arrives mid-work tells the person their edit was not saved',async()=>{
 const {unsavedWorkNote}=await import('../app/lib/subscription-copy.ts');
 const ar=unsavedWorkNote(true),en=unsavedWorkNote(false);
 assert.match(ar,/لم يُحفظ/);
 assert.match(en,/not saved/);
 assert.notEqual(ar,en);
 const screen=readFileSync(new URL('../app/subscription-state.tsx',import.meta.url),'utf8');
 assert.match(screen,/unsaved&&<p className="form-note" role="alert">\{unsavedWorkNote\(ar\)\}/);
 const workspace=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');
 assert.match(workspace,/setLockUnsaved\(true\);setLock\(/,'a refused write must mark the work as lost');
});

test('Grace keeps the club open three days past the end, then the lock lands',()=>{
 const ended=license();
 const inGrace=Date.parse('2026-02-02T00:00:00.000Z');
 assert.equal(licenseState(ended,inGrace).state,'grace');
 assert.equal(licenseState(ended,inGrace).writable,true);
 assert.equal(closedCode(ended,inGrace),null);
 assert.equal(subscriptionClosed(ended,inGrace),false);
 assert.equal(closedCode(license({mode:'trial'}),inGrace),null);
 // Day four: closed, with the same codes as before grace existed.
 assert.equal(closedCode(ended,Date.parse('2026-02-04T00:00:01.000Z')),'subscriptionEnded');
 assert.equal(closedCode(license({mode:'trial'}),Date.parse('2026-02-04T00:00:01.000Z')),'trialExpired');
});

test('Cancellation runs to the end of the period and locks with no grace',()=>{
 const cancelled=license({cancelled_at:'2026-01-20T00:00:00.000Z',cancel_reason:'closing'});
 assert.equal(licenseState(cancelled,Date.parse('2026-01-25T00:00:00.000Z')).writable,true);
 assert.equal(closedCode(cancelled,Date.parse('2026-01-25T00:00:00.000Z')),null);
 assert.equal(closedCode(cancelled,Date.parse('2026-02-02T00:00:00.000Z')),'subscriptionEnded');
});

test('The grace banner and the migration carry the approved three days',()=>{
 const screen=readFileSync(new URL('../app/subscription-state.tsx',import.meta.url),'utf8');
 assert.match(screen,/فترة سماح/);
 assert.match(screen,/graceDaysLeft/);
 const migration=readFileSync(new URL('../supabase/migrations/20261220150000_subscription_grace_cancel.sql',import.meta.url),'utf8');
 assert.match(migration,/ADD COLUMN IF NOT EXISTS grace_until/);
 assert.match(migration,/ADD COLUMN IF NOT EXISTS cancelled_at/);
 assert.match(migration,/set_subscription_cancelled/);
 assert.match(migration,/interval '3 days'/);
 const portal=readFileSync(new URL('../app/api/member-portal/route.ts',import.meta.url),'utf8');
 assert.match(portal,/subscriptionReadOnly/,'members keep reading while the club is locked');
});

test('The ended alert follows the state: grace wording in grace, locked only after',()=>{
 const route=readFileSync(new URL('../app/api/cron/licence-reminders/route.ts',import.meta.url),'utf8');
 assert.match(route,/endedAlertKind\(row,nowMs\)/,'the cron must classify before it speaks');
 assert.match(route,/graceOwnerMessage/);
 assert.match(route,/graceClubMessage/);
 assert.match(route,/subscription_end_alerts\(tenant_id,ends_at,kind\)/,'each kind claims separately');
 const migration=readFileSync(new URL('../supabase/migrations/20261220220000_subscription_end_alert_kinds.sql',import.meta.url),'utf8');
 assert.match(migration,/ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'locked'/);
 assert.match(migration,/PRIMARY KEY \(tenant_id, ends_at, kind\)/);
 assert.match(migration,/CHECK \(kind IN \('grace', 'locked'\)\)/,'kind is constrained to the two alert kinds');
 // A pre-migration 'locked' claim must not suppress the corrected grace alert
 // while the club is still in grace, and grace rows sort ahead of stuck locked rows.
 assert.match(route,/a\.kind='locked'\s+AND \(l\.cancelled_at IS NOT NULL OR COALESCE\(l\.grace_until,l\.ends_at\+interval '3 days'\) <= now\(\)\)/);
 assert.match(route,/ORDER BY \(CASE WHEN l\.cancelled_at IS NULL AND COALESCE\(l\.grace_until,l\.ends_at\+interval '3 days'\) > now\(\) THEN 0 ELSE 1 END\), l\.ends_at/);
});
