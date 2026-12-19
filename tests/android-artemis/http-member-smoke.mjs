// The write half of the API-level gate: register a member through the same
// route and the same operation the manager app uses, then read it back. No
// emulator, no model — the browser layer cannot read the workspace screen on a
// CI emulator (uiautomator dump comes back empty), so this is where the write
// path is actually proven.
//
//   GYMEG_TEST_EMAIL=... GYMEG_TEST_PASSWORD=... node tests/android-artemis/http-member-smoke.mjs
//
// Refuses to write unless the account's club looks like a test club.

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
console.log(`POST /api/session -> ${signIn.status}`);
if (signIn.status !== 200 || !cookie) {
  console.error('sign-in failed; nothing written');
  process.exit(1);
}

const read = async () => {
  const response = await fetch(base + '/api/workspace', { headers: { cookie } });
  if (!response.ok) throw new Error(`GET /api/workspace -> ${response.status}`);
  return response.json();
};

const before = await read();
const owner = before.owner;
const branch = before.state?.branches?.[0]?.id;
const clubName = String(before.state?.settings?.name ?? '');
console.log(`club: "${clubName}" owner=${owner} branch=${branch} revision=${before.revision}`);
if (!owner || !branch) {
  console.error('the packet did not carry an owner and a branch; nothing written');
  process.exit(1);
}
if (!/test/i.test(clubName)) {
  console.error('refusing to write: this account club name does not look like a test club');
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
const name = `TEST-E2E Artemis ${stamp}`;
const phone = '010' + String(Date.now()).slice(-8);
const today = new Date().toISOString().slice(0, 10);

const write = await fetch(base + '/api/workspace', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base, cookie, 'x-gymos-tenant': owner },
  body: JSON.stringify({
    revision: before.revision,
    requestId: 'e2e' + Math.random().toString(36).slice(2) + Date.now().toString(36),
    operation: { type: 'member.save', branch, name, phone, joined: today, expires: today, consent: true },
  }),
});
const writeBody = await write.text();
console.log(`POST /api/workspace member.save -> ${write.status}`);
if (write.status !== 200) {
  console.error(`body: ${writeBody.slice(0, 400)}`);
  console.error('the member was not registered');
  process.exit(1);
}

const after = await read();
const found = (after.state?.members ?? []).some((member) => member.name === name && member.phone === phone);
console.log(`read back: ${found ? 'member present' : 'MEMBER MISSING'} (${name} / ${phone})`);
if (!found) {
  console.error('the route accepted the write but the member is not in the club');
  process.exit(1);
}
console.log(`PASS http member smoke: registered ${name} on the test club and read it back`);
console.log('cleanup: this suite has no delete route for members; the record stays and is named TEST-E2E-* on purpose');
