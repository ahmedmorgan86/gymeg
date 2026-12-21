import assert from 'node:assert/strict';
import {isGymegShell, GYMEG_SHELL_UA} from '../app/lib/biometric-ua.ts';

// The exact user agents the published APKs send, read from the APKs themselves. A page that
// rejects one of these never asks the bridge for the fingerprint state, and the button is simply
// absent with no error anywhere — which is how it was lost on 18 December.
const shipped = [
  'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 GymEGMembersAndroid/1.1.8',
  'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 GymEGManagerAndroid/1.1.9',
  'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 GymEGSupportAndroid/1.0.8',
];
// A device that has not updated still sends the old names.
const older = [
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/119 Mobile Safari/537.36 GymOSMemberAndroid/1.0.4',
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/119 Mobile Safari/537.36 GymOSManagerAndroid/1.0.3',
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/119 Mobile Safari/537.36 GymOSSupportAndroid/1.0.2',
];

for (const ua of [...shipped, ...older]) assert.equal(isGymegShell(ua), true, ua);
for (const ua of [
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 GymEGWeb/1.0',
]) assert.equal(isGymegShell(ua), false, ua);

// Every app is accepted on every screen: one list, not one per page.
for (const ua of shipped) assert.match(ua, GYMEG_SHELL_UA);
console.log('biometric-ua: ' + shipped.length + ' shipped and ' + older.length + ' older markers accepted, browsers rejected');
