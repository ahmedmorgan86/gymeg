import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {StaffDeviceUnconfigured, mintStaffSession, staffDeviceMinterConfig, staffSessionCookieParts} from '../app/lib/staff-device-session.ts';
import {authorityAllows, deviceTokenShape, digestToken, isStaffDeviceClient, staffAuthority, STAFF_DEVICE_TTL_DAYS} from '../app/lib/staff-device.ts';
import {platformOwnerAccountId} from '../app/lib/platform-owner-license.ts';
import {decodeSession} from '../app/lib/supabase-session-codec.ts';
import {clubMembershipGrantsStaff} from '../app/lib/club-staff.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sessionRoute = read('../app/api/staff-device/session/route.ts');
const enrollRoute = read('../app/api/staff-device/enroll/route.ts');
const revokeRoute = read('../app/api/staff-device/revoke/route.ts');
const migration = read('../supabase/migrations/20261210203000_staff_device_credentials.sql');

test('no key means no minter, and the refusal is loud rather than a weaker session', async () => {
  assert.equal(staffDeviceMinterConfig({} ), null);
  assert.equal(staffDeviceMinterConfig({NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co'} ), null);
  await assert.rejects(() => mintStaffSession('owner@example.com'), StaffDeviceUnconfigured);
});

test('the key stays in one place and never reaches the client', () => {
  const lib = read('../app/lib/staff-device-session.ts');
  assert.match(lib, /env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(lib, /env:NodeJS\.ProcessEnv=process\.env/, 'the process environment is the default source');
  assert.match(lib, /legacy Supabase service_role JWT/);
  assert.match(lib, /early 2027/, 'the note about retiring legacy JWT keys is kept');
  assert.doesNotMatch(lib, /NEXT_PUBLIC_SUPABASE_SERVICE/);
  for (const route of [sessionRoute, enrollRoute, revokeRoute]) {
    assert.doesNotMatch(route, /SUPABASE_SERVICE_ROLE_KEY/, 'only the lib reads the key');
  }
});

test('a device can only enrol when the server can actually mint a session', () => {
  assert.match(enrollRoute, /requireStaffDeviceMinter\(\)/, 'enrolment refuses without the key');
  assert.match(enrollRoute, /error:'unconfigured'\},503/, 'and says so as a closed door');
  assert.match(sessionRoute, /StaffDeviceUnconfigured/, 'the session route fails closed too');
  assert.match(sessionRoute, /error:'unconfigured'\},503/);
});

test('a minted session is a fresh pair encoded like the browser cookie', async () => {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), init});
    if (String(url).endsWith('/auth/v1/admin/generate_link')) {
      return new Response(JSON.stringify({properties: {hashed_token: 'hashed-1'}}), {status: 200});
    }
    if (String(url).endsWith('/auth/v1/verify')) {
      return new Response(JSON.stringify({access_token: 'access-1', refresh_token: 'refresh-1'}), {status: 200});
    }
    return new Response('{}', {status: 404});
  };
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key-for-test';
  try {
    const minted = await mintStaffSession('owner@example.com');
    assert.ok(minted, 'a session comes back');
    assert.deepEqual(decodeSession(minted.cookieValue), {a: 'access-1', r: 'refresh-1'});
    assert.equal(calls.length, 2);
    assert.match(calls[0].init.headers.apikey, /service-key-for-test/);
    assert.match(calls[0].init.headers.authorization, /Bearer service-key-for-test/);
    assert.deepEqual(JSON.parse(calls[0].init.body), {type: 'magiclink', email: 'owner@example.com'});
    assert.deepEqual(JSON.parse(calls[1].init.body), {type: 'magiclink', token_hash: 'hashed-1'});
    const parts = staffSessionCookieParts(minted.cookieValue);
    assert.ok(parts.includes('HttpOnly') && parts.includes('SameSite=Lax') && parts.includes('Path=/'));
  } finally {
    globalThis.fetch = original;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

test('an auth server that refuses mints nothing', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({error: 'no'}), {status: 401});
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key-for-test';
  try {
    assert.equal(await mintStaffSession('owner@example.com'), null);
  } finally {
    globalThis.fetch = original;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

test('tokens stay opaque and are only ever stored as a digest', () => {
  const token = 'a'.repeat(64);
  assert.equal(deviceTokenShape(token), token);
  assert.equal(deviceTokenShape('short'), null);
  assert.equal(deviceTokenShape('has spaces'.repeat(4)), null);
  assert.equal(deviceTokenShape(42), null);
  assert.match(digestToken(token), /^[a-f0-9]{64}$/);
  assert.notEqual(digestToken(token), token);
  assert.match(migration, /token_hash text PRIMARY KEY/, 'only the digest is stored');
  assert.doesNotMatch(migration, /^\s*token\s+text/m, 'no column holds the token itself');
  assert.doesNotMatch(migration, /^\s*refresh\w*\s+text/m, 'no column holds a refresh token');
});

test('the app a device came from decides the authority it may carry', () => {
  assert.ok(isStaffDeviceClient('android-management') && isStaffDeviceClient('android-support'));
  assert.ok(!isStaffDeviceClient('android-members'));
  assert.ok(authorityAllows('android-support', 'platform'));
  assert.ok(!authorityAllows('android-support', 'club'), 'the support app needs platform authority');
  assert.ok(authorityAllows('android-management', 'club'));
  assert.ok(authorityAllows('android-management', 'platform'));
  assert.ok(!authorityAllows('android-management', null));
  assert.ok(!authorityAllows('android-support', null));
});

test('authority is re-read at sign-in, not trusted from enrolment', () => {
  assert.match(sessionRoute, /staffAuthority\(row\.user_id\)/, 'the live authority decides');
  assert.match(sessionRoute, /authorityAllows\(row\.client/, 'against the app the device came from');
  assert.match(sessionRoute, /revoked=true WHERE token_hash=\$1/, 'a removed person loses the device');
  assert.match(sessionRoute, /error:'expired'\},401/, 'and is told to sign in again');
  const lib = read('../app/lib/staff-device.ts');
  assert.match(lib, /NOT revoked AND role IN \('owner','manager'\)/, 'only a live owner or manager membership counts');
  assert.match(lib, /FROM gymos\.platform_admins/, 'and a missing platform row does not count');
  assert.match(lib, /NOT LIKE '\[deleted\]%'/, 'a deleted club does not count');
  assert.match(lib, /set_config\('app\.tenant',\$1,true\)/, 'the club check is scoped to that one tenant');
  assert.doesNotMatch(lib, /JOIN gymos\.tenants/, 'the membership read does not join a table it has no scope for');
});

test('sign out everywhere bumps the epoch, which invalidates every device at once', () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS gymos\.staff_device_epoch/);
  assert.match(migration, /staff_device_sign_out_everywhere/);
  assert.match(migration, /version = gymos\.staff_device_epoch\.version \+ 1/);
  assert.match(migration, /d\.version = COALESCE\(e\.version, 1\)/, 'login only honours the current epoch');
  assert.match(revokeRoute, /staff_device_sign_out_everywhere/, 'the route uses it');
  assert.match(revokeRoute, /body\.all===true/, 'behind the explicit all flag');
});

test('the credential is shorter-lived than the member one and lists per device', () => {
  assert.equal(STAFF_DEVICE_TTL_DAYS, 30);
  assert.match(enrollRoute, /STAFF_DEVICE_TTL_DAYS\*86400000/);
  assert.match(enrollRoute, /email text NOT NULL|user\.email/, 'the email is kept so a session can be minted');
  assert.match(revokeRoute, /device_id=\$2/, 'one device can be revoked on its own');
  const list = read('../app/api/staff-device/route.ts');
  assert.match(list, /FROM gymos\.staff_device_credentials WHERE user_id=\$1 AND NOT revoked/);
  assert.doesNotMatch(list, /token_hash/, 'the list never exposes the digest');
});

test('the table, its policy and its grants follow the member migration', () => {
  assert.match(migration, /ALTER TABLE gymos\.staff_device_credentials ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /FORCE ROW LEVEL SECURITY/);
  assert.match(migration, /GRANT SELECT, INSERT, UPDATE, DELETE ON gymos\.staff_device_credentials TO gymos_app/);
  assert.match(migration, /LANGUAGE sql SECURITY DEFINER/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION gymos\.staff_device_login\(text\) TO gymos_app/);
});

test('the platform owner carries platform authority without a gymos.platform_admins row', async () => {
  const owner = '1b7b6ae8-0bd2-438a-b9a3-4ea7f8a4655c';
  const previous = process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID;
  try {
    process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID = owner;
    // No database is reachable in this test: the owner binding must answer before any pool is asked.
    assert.equal(await staffAuthority(owner), 'platform', 'the bound owner is the platform authority');
    assert.equal(authorityAllows('android-support', await staffAuthority(owner)), true, 'so the support app may enrol');
    // An invalid or absent binding grants nothing: the licence module returns null, so the owner
    // check cannot match anyone and authority falls through to the membership lookup.
    process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID = 'not-a-uuid';
    assert.equal(platformOwnerAccountId(), null, 'an invalid binding is no binding');
    delete process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID;
    assert.equal(platformOwnerAccountId(), null, 'an absent binding is no binding');
  } finally {
    if (previous === undefined) delete process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID; else process.env.GYMOS_PLATFORM_OWNER_ACCOUNT_ID = previous;
  }
});

test('the owner binding is the one place staff authority learns the owner', () => {
  const lib = read('../app/lib/staff-device.ts');
  assert.match(lib, /platformOwnerAccountId\(\)===userId/, 'the owner check reads the licence binding');
  assert.match(lib, /import \{platformOwnerAccountId\} from '\.\/platform-owner-license\.ts'/, 'and it comes from the licence module, not a literal');
  assert.doesNotMatch(lib, /fbf6cf7d-0c30-487e-93b7-a2b772e524c8/, 'no hard-coded owner id in the authority path');
});

test('a club owner or manager carries club authority wherever the clubs are kept', async () => {
  assert.equal(clubMembershipGrantsStaff({role: 'owner', revoked: false}), true, 'the club owner is staff authority');
  assert.equal(clubMembershipGrantsStaff({role: 'manager', revoked: false}), true, 'so is a manager');
  assert.equal(clubMembershipGrantsStaff({role: 'owner', revoked: 0}), true, 'a Firestore falsey revoked flag still counts');
  assert.equal(clubMembershipGrantsStaff({role: 'reception', revoked: false}), false, 'reception is not manager authority');
  assert.equal(clubMembershipGrantsStaff({role: 'coach', revoked: false}), false, 'a coach is not manager authority');
  assert.equal(clubMembershipGrantsStaff({role: 'owner', revoked: true}), false, 'a revoked membership grants nothing');
  assert.equal(clubMembershipGrantsStaff({}), false, 'no role is no authority');
  const lib = read('../app/lib/staff-device.ts');
  assert.match(lib, /isFirestorePersistence\(\)/, 'authority asks which backend the deployment uses');
  assert.match(lib, /firestoreClubAuthority\(userId\)/, 'and reads club membership from the store the clubs are in');
  const firestore = read('../app/lib/firestore-commercial.ts');
  assert.match(firestore, /collection\('tenant_memberships'\)\.where\('user_id', '==', userId\)/, 'the membership read is scoped to this user');
  assert.match(firestore, /startsWith\('\[deleted\]'\)/, 'a deleted club grants nothing');
});

test('club authority is read inside the row-level-security scope, not around it', () => {
  const lib = read('../app/lib/staff-device.ts');
  assert.match(lib, /set_config\('app\.actor',\$1,true\)/, 'the transaction names the user as the actor');
  assert.match(lib, /await client\.query\('BEGIN'\)/, 'inside a transaction, so the setting is local');
  assert.match(lib, /await client\.query\('COMMIT'\)/, 'and the read is committed');
  assert.match(lib, /ROLLBACK/, 'a failure rolls back rather than leaking the scope');
  assert.doesNotMatch(lib, /set_config\('app\.platform'/, 'authority never grants itself the platform scope');
});

test('the one-time token is read from the shape the auth server actually returns', () => {
  const lib = read('../app/lib/staff-device-session.ts');
  assert.match(lib, /link\.json\.hashed_token/, 'the top-level hashed_token is what GoTrue returns');
  assert.match(lib, /properties\?\.hashed_token/, 'the older nested shape stays supported');
  assert.match(lib, /token_hash:hashed/, 'and that token is what gets redeemed');
  assert.match(lib, /\/verify/, 'through the verify endpoint');
});
