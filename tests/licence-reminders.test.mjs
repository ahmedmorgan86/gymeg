import {test} from 'node:test';
import assert from 'node:assert/strict';
import {daysUntil,reminderStep,reminderText} from '../app/lib/licence-reminders.ts';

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

test('the warning says the account locks and the data stays',()=>{
 const text=reminderText(1,'2026-12-31T00:00:00.000Z',{});
 assert.match(text,/بيتقفل/);
 assert.match(text,/محفوظة/);
});

test('a single day reads naturally in Arabic',()=>{
 assert.match(reminderText(1,'2026-12-31T00:00:00.000Z',{}),/يوم واحد/);
});
