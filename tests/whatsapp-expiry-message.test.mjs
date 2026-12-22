// The WhatsApp message a club sends says when the membership ends. A member who has
// already booked their next period carries that booked end in `member.expires`, so a
// message built from it tells the member they have longer than they do - the exact
// wording a member quotes back at renewal. The message has to carry the end of the
// period they are in now.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});

const {displayExpiry} = await import('../app/lib/membership-periods.ts');
const {displayDate} = await import('../app/lib/display-date.ts');

// A member in a period running to 16/01/2027 who has already booked the next one to
// 17/03/2027: `expires` holds the booked end, the period they are in ends first.
const renewedEarly = {
  id: 'm-1', name: 'Audit Member One', expires: '2027-03-17',
  membershipPeriods: [
    {id: 'p-1', plan: 'plan-1', start: '2026-12-01', end: '2027-01-16', visits: null},
    {id: 'p-2', plan: 'plan-1', start: '2027-01-17', end: '2027-03-17', visits: null},
  ],
};

test('the displayed end is the period the member is in, not the next booked one', () => {
  assert.equal(displayExpiry(renewedEarly, '2026-12-22'), '2027-01-16');
  assert.equal(displayDate(displayExpiry(renewedEarly, '2026-12-22')), '16/01/2027');
  // The raw field still says 17/03/2027 - that is what the message used to print.
  assert.equal(displayDate(renewedEarly.expires), '17/03/2027');
});

test('a member with no period falls back to the stored end', () => {
  assert.equal(displayExpiry({id: 'm-2', expires: '2027-02-01'}, '2026-12-22'), '2027-02-01');
});

test('a cancelled period is not the displayed end', () => {
  const cancelled = {id: 'm-3', expires: '2027-05-01', membershipPeriods: [
    {id: 'p-9', plan: 'plan-1', start: '2026-12-01', end: '2027-01-16', visits: null, cancelled: true},
  ]};
  assert.equal(displayExpiry(cancelled, '2026-12-22'), '2027-05-01');
});

// Both places that write the end into a message read it through displayExpiry: the
// example on the member's own WhatsApp card, and the parameter the sender fills in.
test('both message paths read the end through displayExpiry', () => {
  const route = readFileSync(new URL('../app/api/member-whatsapp/route.ts', import.meta.url), 'utf8');
  assert.match(route, /displayExpiry\(member,dayAt\(new Date\(\)\.toISOString\(\),state\.settings\.timezone\)\)/);
  assert.doesNotMatch(route, /lang,member\.expires,/);
  const sender = readFileSync(new URL('../app/lib/whatsapp.ts', import.meta.url), 'utf8');
  assert.match(sender, /renderParameter\(p,m,state\.settings\.name,\{expires:displayExpiry\(m,today\)\}\)/);
  assert.match(sender, /extra\?\.expires\?\?m\.expires/);
  // The message staff compose and send by hand fills {expires} from the same helper.
  const manual = readFileSync(new URL('../app/lib/manual-whatsapp.ts', import.meta.url), 'utf8');
  assert.match(manual, /expires:displayExpiry\(m,dayAt\(now,s\.settings\.timezone\)\)/);
  assert.doesNotMatch(manual, /expires:m\.expires/);
});
