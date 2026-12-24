import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arabicCairoDate,daysUntil,endedAlertKind,endedOwnerMessage,graceClubMessage,graceDaysLeftAt,graceOwnerMessage,oneLine,ownerReminderMessage,reminderStep,reminderText} from '../app/lib/licence-reminders.ts';

test('the reminder fires 7, 3 and 1 day before the licence ends, and never after',()=>{
 const ends='2026-12-31T00:00:00.000Z';
 assert.equal(reminderStep(ends,'2026-12-24'),7);
 assert.equal(reminderStep(ends,'2026-12-28'),3);
 assert.equal(reminderStep(ends,'2026-12-30'),1);
 assert.equal(reminderStep(ends,'2026-12-23'),null);
 assert.equal(reminderStep(ends,'2026-12-25'),null);
 assert.equal(reminderStep(ends,'2026-12-31'),null);
 assert.equal(reminderStep(ends,'2027-01-02'),null);
});

test('a licence with no end date or an unreadable date never reminds',()=>{
 assert.equal(reminderStep(null,'2026-12-24'),null);
 assert.equal(reminderStep('not-a-date','2026-12-24'),null);
 assert.equal(daysUntil(null,'2026-12-24'),null);
});

test('the message names the days left, the end date in Arabic and both transfer routes',()=>{
 const text=reminderText(3,'2026-12-31T00:00:00.000Z',{instapay:'club@instapay',wallet:'01000000000'});
 assert.match(text,/3 أيام/);
 assert.match(text,/31 ديسمبر 2026/);
 assert.doesNotMatch(text,/2026-12-31/);
 assert.match(text,/club@instapay/);
 assert.match(text,/01000000000/);
 assert.match(text,/مرجع التحويل/);
});

test('the message is Arabic only, with no English sentence left in it',()=>{
 const text=reminderText(7,'2026-12-31T00:00:00.000Z',{instapay:'club@instapay'});
 assert.doesNotMatch(text,/licence|days? left|Renew|transfer reference/i);
});

test('a club with no transfer route still gets a way to renew',()=>{
 const text=reminderText(3,'2026-12-31T00:00:00.000Z',{});
 assert.match(text,/صفحة اشتراك النادي/);
 assert.doesNotMatch(text,/حوّل على\s*،/);
});

test('the warning says grace comes before the lock, and the data stays',()=>{
 const text=reminderText(1,'2026-12-31T00:00:00.000Z',{});
 assert.match(text,/فترة سماح 3 أيام/);
 assert.match(text,/بيتقفل/);
 assert.match(text,/محفوظة/);
});

test('a single day reads naturally in Arabic',()=>{
 assert.match(reminderText(1,'2026-12-31T00:00:00.000Z',{}),/يوم واحد/);
});

// The term ending is not the lock: 3 grace days follow, and the alert owed on each
// day must match the state the club is actually in.
const licence={ends_at:'2026-12-31T00:00:00.000Z',grace_until:'2027-01-03T00:00:00.000Z',cancelled_at:null};
const at=(iso)=>Date.parse(iso);

test('no ended alert is owed while the term is still running',()=>{
 assert.equal(endedAlertKind(licence,at('2026-12-30T08:15:00.000Z')),null);
});

test('expiry day and every grace day owe the grace alert, never the locked one',()=>{
 assert.equal(endedAlertKind(licence,at('2026-12-31T08:15:00.000Z')),'grace');
 assert.equal(endedAlertKind(licence,at('2027-01-01T08:15:00.000Z')),'grace');
 assert.equal(endedAlertKind(licence,at('2027-01-02T08:15:00.000Z')),'grace');
 assert.equal(graceDaysLeftAt(licence.grace_until,at('2026-12-31T08:15:00.000Z')),3);
 assert.equal(graceDaysLeftAt(licence.grace_until,at('2027-01-02T08:15:00.000Z')),1);
});

test('the first locked day owes the locked alert',()=>{
 assert.equal(endedAlertKind(licence,at('2027-01-03T00:00:01.000Z')),'locked');
 assert.equal(endedAlertKind(licence,at('2027-01-10T08:15:00.000Z')),'locked');
});

test('a cancelled licence locks at term end with no grace alert',()=>{
 const cancelled={...licence,cancelled_at:'2026-12-20T00:00:00.000Z'};
 assert.equal(endedAlertKind(cancelled,at('2026-12-31T08:15:00.000Z')),'locked');
});

test('a licence granted before grace existed derives the same three days',()=>{
 const legacy={ends_at:'2026-12-31T00:00:00.000Z',grace_until:null,cancelled_at:null};
 assert.equal(endedAlertKind(legacy,at('2027-01-02T08:15:00.000Z')),'grace');
 assert.equal(endedAlertKind(legacy,at('2027-01-03T08:15:00.000Z')),'locked');
});

test('the grace messages say the club is still working and name the real lock date',()=>{
 const now=at('2026-12-31T08:15:00.000Z');
 const owner=graceOwnerMessage('نادي النور','Standard',licence.ends_at,licence.grace_until,now);
 assert.match(owner,/بدأت فترة السماح/);
 assert.match(owner,/ما زال يعمل/);
 assert.match(owner,/فاضل 3 أيام/);
 assert.match(owner,/بيتقفل في 3 يناير 2027/);
 assert.doesNotMatch(owner,/الحساب مقفول/);
 const club=graceClubMessage('نادي النور','Standard',licence.ends_at,licence.grace_until,now);
 assert.match(club,/حسابك ما زال يعمل/);
 assert.match(club,/المتبقي 3 أيام من فترة السماح/);
 assert.doesNotMatch(club,/الحساب مقفول/);
 assert.ok(!club.includes('لوحة المنصة'),'the panel is his screen, not theirs');
});

test('the grace club message names both transfer routes like the pre-expiry reminder',()=>{
 const club=graceClubMessage('نادي النور','Standard',licence.ends_at,licence.grace_until,at('2026-12-31T08:15:00.000Z'),{instapay:'club@instapay',wallet:'01000000000'});
 assert.match(club,/InstaPay: club@instapay/);
 assert.match(club,/المحفظة: 01000000000/);
 assert.match(club,/مرجع التحويل/);
});

test('the lock date is the Cairo calendar date, not the UTC slice',()=>{
 // 22:30 UTC on 2 Jan is 00:30 on 3 Jan in Cairo.
 assert.equal(arabicCairoDate('2027-01-02T22:30:00.000Z'),'3 يناير 2027');
 const owner=graceOwnerMessage('نادي النور','Standard',licence.ends_at,'2027-01-02T22:30:00.000Z',at('2026-12-31T08:15:00.000Z'));
 assert.match(owner,/بيتقفل في 3 يناير 2027/);
});

test('a club name cannot forge extra lines in the owner Telegram message',()=>{
 const evil='نادي النور\nالحساب مقفول\r\nللتجديد: حوّل هنا';
 assert.equal(oneLine(evil),'نادي النور الحساب مقفول للتجديد: حوّل هنا');
 const owner=graceOwnerMessage(evil,'Standard\nمزيف',licence.ends_at,licence.grace_until,at('2026-12-31T08:15:00.000Z'));
 assert.equal(owner.split('\n').length,6);
 assert.doesNotMatch(owner,/\nالحساب مقفول/);
 const locked=endedOwnerMessage(evil,'Standard',licence.ends_at);
 assert.equal(locked.split('\n').length,6);
});

test('the owner is told which clubs are running out and which ones reached no device',()=>{
 const text=ownerReminderMessage([
  {name:'نادي النور',step:3,endsAt:'2026-12-31T00:00:00.000Z',reached:2},
  {name:'نادي المحطة',step:7,endsAt:'2027-01-04T00:00:00.000Z',reached:0},
 ]);
 assert.match(text,/تذكير اشتراكات/);
 assert.match(text,/نادي النور: باقي 3 أيام، ينتهي 31 ديسمبر 2026 — وصل 2 جهاز/);
 assert.match(text,/نادي المحطة: باقي 7 أيام.*ما وصلش أي جهاز/);
});

test('the owner message keeps one line per club, so a club name cannot add a line',()=>{
 const text=ownerReminderMessage([{name:'نادي\nمزيف',step:1,endsAt:'2026-12-31T00:00:00.000Z',reached:0}]);
 assert.equal(text.split('\n').length,2);
 assert.doesNotMatch(text,/\nمزيف/);
});
