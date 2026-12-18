// The API-level half of the Android suite: the same sign-in the apps perform,
// over plain HTTP, with no emulator and no model. It answers one question —
// does the live auth path accept the test owner and hand back a session — in
// about a second, so a red run says "the server broke" before anyone waits on
// an emulator to say the same thing.
//
//   GYMEG_TEST_EMAIL=... GYMEG_TEST_PASSWORD=... node tests/android-artemis/http-smoke.mjs
//
// Exit 0 = signed in, 1 = refused, 2 = the harness could not run.

const base = (process.env.GYMEG_BASE_URL || 'https://gymeg.com').replace(/\/+$/, '');
const email = process.env.GYMEG_TEST_EMAIL;
const password = process.env.GYMEG_TEST_PASSWORD;

if (!email || !password) {
  console.error('GYMEG_TEST_EMAIL and GYMEG_TEST_PASSWORD are required');
  process.exit(2);
}

const response = await fetch(base + '/api/session', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email, password }),
});

const body = await response.text();
const cookies = response.headers.getSetCookie?.() ?? [];
const sessionCookie = cookies.find((cookie) => /session/i.test(cookie));

console.log(`POST ${base}/api/session -> ${response.status}`);
console.log(`cookies: ${cookies.length}, session cookie: ${sessionCookie ? 'present' : 'absent'}`);
if (response.status !== 200) console.log(`body: ${body.slice(0, 300)}`);

if (response.status !== 200) {
  console.error('the sign-in route refused the test account');
  process.exit(1);
}
if (!sessionCookie) {
  console.error('signed in but no session cookie came back');
  process.exit(1);
}
// Sign straight back out: a smoke run must not leave a session behind on the
// live account. The route signs out globally, which is what the app does.
const signOut = await fetch(base + '/api/session', {
  method: 'DELETE',
  headers: { origin: base, cookie: sessionCookie.split(';')[0] },
});
console.log(`DELETE ${base}/api/session -> ${signOut.status}`);
if (signOut.status !== 200) {
  console.error('signed in but the sign-out route refused; a session may be left open');
  process.exit(1);
}
console.log('PASS http smoke: the test account signs in, gets a session, and signs out');
