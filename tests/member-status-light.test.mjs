import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const route = readFileSync(new URL('../app/api/member-portal/route.ts', import.meta.url), 'utf8');
const status = readFileSync(new URL('../app/lib/member-status.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

// The full portal answer is 82 KB compressed and the app polled it every 15 seconds: 472 MB
// a day per open app, the largest line in the Supabase egress bill. The poll now asks for a
// kilobyte-sized status shape and the whole view is fetched only when a person acts.
test('the light status shape carries only what changes minute to minute', () => {
  assert.match(route, /function portalShape\(body:PortalBody,request:Request\)/, 'one shape function');
  assert.match(route, /if\(url\.searchParams\.get\('status'\)!=='1'\)return body;/, 'the full body is untouched without the flag');
  assert.match(status, /export function portalStatus\(/, 'one builder for both paths');
  for (const field of ['occupancy', 'unread', 'issue', 'credit', 'nextClass', 'asOf']) {
    assert.match(status, new RegExp('\\b' + field + '\\b'), `the light shape carries ${field}`);
  }
  const uses = [...route.matchAll(/reply\(portalShape\(/g)].length;
  assert.equal(uses, 3, 'every authenticated portal answer goes through the shape function');
});

test('the member app polls the light shape and keeps the full view for actions', () => {
  assert.match(app, /fetch\('\/api\/member-portal\?status=1'/, 'the poll asks for the status shape');
  assert.match(app, /if\(r\.status===401\|\|r\.status===403\|\|r\.status===404\)void load\(club\)/, 'a signed-out light poll falls back to the full load');
<<<<<<< HEAD
  assert.match(app, /setInterval\(\(\)=>\{if\(document\.visibilityState!=='visible'\)return;poll\(\);\},60000\)/, 'still one poll a minute, only while visible');
=======
  assert.match(app, /setInterval\(\(\)=>\{if\(live\|\|document\.visibilityState!=='visible'\)return;poll\(\);\},300000\)/, 'the fallback poll is five minutes, stands down while the socket is live, and only while visible');
>>>>>>> 6e2e184c (ci: the licence reminder job reads the route JSON, not just the status code (#914))
});
