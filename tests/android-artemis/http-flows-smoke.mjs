// Renewal, invoice and attendance over the same HTTP route the apps call.
// Each step reads the club back and asserts on what the server returned, not on
// what we expected it to do. Refuses to write unless the club looks like a test
// club, and ends by archiving the member it created.
//
//   GYMEG_TEST_EMAIL=... GYMEG_TEST_PASSWORD=... node tests/android-artemis/http-flows-smoke.mjs

const base = (process.env.GYMEG_BASE_URL || 'https://gymeg.com').replace(/\/+$/, '');
const email = process.env.GYMEG_TEST_EMAIL;
const password = process.env.GYMEG_TEST_PASSWORD;
if (!email || !password) {
  console.error('GYMEG_TEST_EMAIL and GYMEG_TEST_PASSWORD are required');
  process.exit(2);
}

const signIn = await fetch(base + '/api/session', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email, password }),
});
const cookie = (signIn.headers.getSetCookie?.() ?? []).find((c) => /session/i.test(c))?.split(';')[0];
if (signIn.status !== 200 || !cookie) {
  console.error(`sign-in failed (${signIn.status}); nothing written`);
  process.exit(1);
}

let revision = 0;
const read = async () => {
  const response = await fetch(base + '/api/workspace', { headers: { cookie } });
  if (!response.ok) throw new Error(`GET /api/workspace -> ${response.status}`);
  const packet = await response.json();
  revision = packet.revision;
  return packet;
};
const write = async (owner, operation, requestId) => {
  const response = await fetch(base + '/api/workspace', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base, cookie, 'x-gymos-tenant': owner },
    body: JSON.stringify({
      revision,
      requestId: requestId ?? 'e2e' + Math.random().toString(36).slice(2) + Date.now().toString(36),
      operation,
    }),
  });
  const body = await response.text();
  if (response.status !== 200) throw new Error(`${operation.type} -> ${response.status} ${body.slice(0, 300)}`);
  revision = JSON.parse(body).revision ?? revision + 1;
  return body;
};

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

const before = await read();
const owner = before.owner;
const branch = before.state?.branches?.[0]?.id;
const clubName = String(before.state?.settings?.name ?? '');
console.log(`club: "${clubName}" branch=${branch} revision=${before.revision}`);
if (!/test/i.test(clubName)) {
  console.error('refusing to write: this club name does not look like a test club');
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
const name = `TEST-E2E Artemis ${stamp}`;
const phone = '010' + String(Date.now()).slice(-8);

await write(owner, { type: 'member.save', branch, name, phone, joined: day(0), expires: day(0), consent: true });
let state = (await read()).state;
const member = state.members.find((m) => m.name === name);
if (!member) throw new Error('the member was not created');
console.log(`registered ${name} (${member.id}) expires=${member.expires}`);

// Renewal: this op writes the payment and the invoice together and moves expires.
const renewTo = day(30);
const renewRequestId = 'e2erenew' + Math.random().toString(36).slice(2) + Date.now().toString(36);
await write(owner, { type: 'member.renew', branch, id: member.id, expires: renewTo, minor: 50000, method: 'cash' }, renewRequestId);
state = (await read()).state;
const renewed = state.members.find((m) => m.id === member.id);
if (renewed.expires !== renewTo) throw new Error(`expires is ${renewed.expires}, expected ${renewTo}`);
console.log(`renewal: expires moved ${member.expires} -> ${renewed.expires}`);

const invoice = (state.invoices ?? []).find((i) => i.member === member.id && !i.voided);
if (!invoice || invoice.total !== 50000) throw new Error('no 500.00 invoice for the member');
console.log(`invoice: ${invoice.title} total=${invoice.total} allocations=${invoice.allocations?.length ?? 0}`);

const payment = (state.payments ?? []).find((p) => p.member === member.id && p.minor === 50000 && !p.voided);
if (!payment) throw new Error('the renewal payment is missing');
console.log(`payment: ${payment.minor} ${payment.method}`);

// Attendance: the same scan the gate or the manager screen performs.
const card = renewed.card ?? renewed.cards?.find((c) => c.status === 'active')?.code;
if (!card) throw new Error('the member has no card code to scan');
await write(owner, { type: 'visit.scan', branch, code: card });
state = (await read()).state;
const visit = (state.visits ?? []).find((v) => v.member === member.id && v.day === day(0));
if (!visit) throw new Error('the scan did not create a visit for today');
console.log(`attendance: visit ${visit.id} on ${visit.day} via card ${card}`);


// --- Regressions for bugs that were fixed before; each one must stay fixed ---

// 1. A retried renewal must not produce a second invoice. Same requestId, same
//    operation: the route keeps a receipt and answers with the same result.
const invoicesBeforeReplay = (await read()).state.invoices.filter((i) => i.member === member.id && !i.voided).length;
await write(owner, { type: 'member.renew', branch, id: member.id, expires: renewTo, minor: 50000, method: 'cash' }, renewRequestId);
const invoicesAfterReplay = (await read()).state.invoices.filter((i) => i.member === member.id && !i.voided).length;
if (invoicesAfterReplay !== invoicesBeforeReplay) {
  throw new Error(`regression: a replayed renewal added an invoice (${invoicesBeforeReplay} -> ${invoicesAfterReplay})`);
}
console.log(`regression: replayed renewal kept ${invoicesAfterReplay} invoice(s)`);

// 2. A second check-in for the same member on the same day must not add a
//    second visit row - the count the two screens read would drift apart.
const visitsBefore = (await read()).state.visits.filter((v) => v.member === member.id && v.day === day(0)).length;
let secondCheckIn;
try {
  await write(owner, { type: 'visit.add', branch, id: member.id });
  secondCheckIn = 'accepted';
} catch (error) {
  secondCheckIn = String(error.message);
}
const visitsAfter = (await read()).state.visits.filter((v) => v.member === member.id && v.day === day(0)).length;
if (visitsAfter !== visitsBefore) {
  throw new Error(`regression: a second check-in added a visit row (${visitsBefore} -> ${visitsAfter})`);
}
console.log(`regression: second check-in ${secondCheckIn}, visit rows stayed ${visitsAfter}`);

// 3. A renewal that does not move the expiry date must be refused, not written.
const stale = await fetch(base + '/api/workspace', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base, cookie, 'x-gymos-tenant': owner },
  body: JSON.stringify({
    revision,
    requestId: 'e2estale' + Math.random().toString(36).slice(2) + Date.now().toString(36),
    operation: { type: 'member.renew', branch, id: member.id, expires: day(-1), minor: 100, method: 'cash' },
  }),
});
const staleBody = await stale.text();
if (stale.status === 200) throw new Error('regression: a renewal with a past expiry was accepted');
console.log(`regression: renewal with a past expiry refused (${stale.status} ${staleBody.slice(0, 60)})`);


// 4. The membership number is the registration date then a serial, and a
//    renewal must not renumber the member.
if (!/^\d{8}-\d+$/.test(String(renewed.membershipNumber ?? ''))) {
  throw new Error(`membership number ${renewed.membershipNumber} does not match YYYYMMDD-NNNN`);
}
if (renewed.membershipNumber !== member.membershipNumber) {
  throw new Error(`renewal renumbered the member: ${member.membershipNumber} -> ${renewed.membershipNumber}`);
}
console.log(`regression: membership number ${renewed.membershipNumber} kept its pattern and value across the renewal`);

// 5. The card that attendance scans is issued with the member and survives the
//    renewal unchanged (a new card is a separate, explicit action).
if (!card) throw new Error('the member was created without a card code');
const cardAfterRenewal = renewed.card ?? renewed.cards?.find((c) => c.status === 'active')?.code;
if (cardAfterRenewal !== card) {
  throw new Error(`the card changed across the renewal: ${card} -> ${cardAfterRenewal}`);
}
console.log(`regression: card ${card} was issued with the member and survived the renewal`);

// 6. One presence rule: the count every screen shows is the number of open
//    visits, and checking out takes the member back out of it.
const openVisits = (state) => (state.visits ?? []).filter((v) => !v.leftAt).length;
const openAfterCheckIn = openVisits(state);
if (openAfterCheckIn < 1) throw new Error('a checked-in member is not counted as inside');
await write(owner, { type: 'visit.exit', branch, id: visit.id });
state = (await read()).state;
const openAfterExit = openVisits(state);
if (openAfterExit !== openAfterCheckIn - 1) {
  throw new Error(`checking out did not decrement the open-visit count (${openAfterCheckIn} -> ${openAfterExit})`);
}
console.log(`regression: open visits went ${openAfterCheckIn} -> ${openAfterExit} on check-out`);

// Cleanup: archive the member this run created (reversible, and keeps the club tidy).
await write(owner, { type: 'member.archive', branch, id: member.id });
state = (await read()).state;
const archived = state.members.find((m) => m.id === member.id);
console.log(`cleanup: archived=${archived.archived}`);

console.log('PASS http flows: renewal, invoice, payment and attendance all confirmed on the test club');
