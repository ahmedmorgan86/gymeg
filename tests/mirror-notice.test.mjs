import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ageMinutes,stampText,memberStampText,refusalText,refusedActionFor,mirrorRefusalMessage} from '../app/lib/mirror-notice.ts';

// The copy the club is looking at is the backup, and the words have to carry that fact with a
// real time in them. A stamp with an invented time is worse than no stamp, so an unknown refresh
// time must degrade to a stated bound rather than a guess.
const NOW=Date.parse('2026-12-15T09:00:00.000Z');
const notice=(minutesAgo)=>({asOf:minutesAgo===null?null:new Date(NOW-minutesAgo*60000).toISOString(),boundMinutes:120});

test('the age is the real distance from the mirror refresh, and unknown is not zero',()=>{
  assert.equal(ageMinutes(notice(0),NOW),0);
  assert.equal(ageMinutes(notice(59),NOW),59);
  assert.equal(ageMinutes(notice(125),NOW),125);
  assert.equal(ageMinutes({asOf:null,boundMinutes:120},NOW),null);
  assert.equal(ageMinutes({asOf:'not-a-date',boundMinutes:120},NOW),null);
});

test('the staff stamp reads like a sentence in both languages and states the real age',()=>{
  assert.equal(stampText(notice(125),false,NOW),'This is a backup copy · last updated 2 hours 5 minutes ago');
  assert.equal(stampText(notice(125),true,NOW),'دي نسخة احتياطية · آخر تحديث قبل ساعتين و5 دقائق');
  assert.equal(stampText(notice(0),false,NOW),'This is a backup copy · last updated less than a minute ago');
  assert.equal(stampText(notice(60),false,NOW),'This is a backup copy · last updated 1 hour ago');
});

test('an unknown refresh time states its bound instead of inventing a time',()=>{
  const unknown={asOf:null,boundMinutes:120};
  assert.equal(stampText(unknown,false,NOW),'This is a backup copy · the last refresh is not confirmed, it may be older than 2 hours');
  assert.match(stampText(unknown,true,NOW),/أقدم من ساعتين/);
  assert.equal(memberStampText(unknown,false,NOW),'This information may be a little out of date (older than 2 hours)');
});

test('the member wording is shorter and carries no technical words',()=>{
  const member=memberStampText(notice(30),false,NOW);
  assert.equal(member,'This information is from 30 minutes ago');
  assert.ok(!/backup copy|mirror/i.test(member),'member wording must not say backup copy');
  assert.match(memberStampText(notice(30),true,NOW),/البيانات دي من آخر تحديث قبل 30 دقيقة/);
});

test('a refusal says what was not done, in both languages',()=>{
  assert.equal(refusalText('money',false),'Payments and invoices are not available on the backup copy, and nothing was charged');
  assert.match(refusalText('money',true),/ما اتنفذتش/);
  assert.equal(refusalText('memberCheckin',false),'Check-in is not available right now, and this attempt was not recorded');
  assert.equal(refusalText('attendance',false,false),'The visit was not recorded · check-in is not available on the backup copy');
});

test('a visit the device already holds is never described as lost',()=>{
  assert.equal(refusalText('attendance',false,true),'The visit is saved on this device and will send itself when the connection returns');
  assert.match(refusalText('attendance',true,true),/اتحفظت على الجهاز/);
  // And the same action without a device copy must say it was not recorded.
  assert.match(refusalText('attendance',true,false),/ما اتسجلتش/);
});

test('operations map to the right refusal, and ordinary edits map to none',()=>{
  assert.equal(refusedActionFor('visit.scan'),'attendance');
  assert.equal(refusedActionFor('visit.offline'),'attendance');
  assert.equal(refusedActionFor('payment.add'),'money');
  assert.equal(refusedActionFor('invoice.pay'),'money');
  assert.equal(refusedActionFor('member.renew'),'money');
  assert.equal(refusedActionFor('member.checkin'),'memberCheckin');
  assert.equal(refusedActionFor('member.save'),null);
  assert.equal(refusedActionFor('settings.save'),null);
  assert.equal(refusedActionFor('class.book'),null);
});

test('only the mirror refusal code produces a mirror sentence',()=>{
  assert.equal(mirrorRefusalMessage(503,'readOnlyFailover','visit.scan',false,true),refusalText('attendance',false,true));
  assert.equal(mirrorRefusalMessage(503,'readOnlyFailover','payment.add',true),refusalText('money',true));
  // A conflict, a validation error or a generic 503 is not a mirror refusal and must keep its own words.
  assert.equal(mirrorRefusalMessage(409,'conflict','visit.scan',false),null);
  assert.equal(mirrorRefusalMessage(400,'invalid','member.save',false),null);
  assert.equal(mirrorRefusalMessage(503,'unavailable','visit.scan',false),null);
});

test('an unknown operation still gets a refusal that says nothing was recorded',()=>{
  const text=mirrorRefusalMessage(503,'readOnlyFailover','some.new.operation',false);
  assert.equal(text,refusalText('attendance',false,false));
});
