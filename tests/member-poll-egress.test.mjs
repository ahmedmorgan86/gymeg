import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

// The portal answer is the whole member view: 82 KB compressed per poll measured on the
// served build. At 15 seconds that is about 472 MB a day per open app, which is the bulk
// of the Supabase egress bill. A minute apart, and nothing while the app is hidden.
<<<<<<< HEAD
test('the member app polls once a minute and never in the background', () => {
  assert.match(app, /setInterval\(\(\)=>\{if\(document\.visibilityState!=='visible'\)return;poll\(\);\},60000\)/,
    'one poll a minute, and only while the app is visible');
=======
test('the member app listens on its club channel and keeps a five-minute fallback poll, never in the background', () => {
  assert.match(app, /client\.channel\('club:'\+tenant\+':workspace'\)/,
    'the club channel is the path, not the timer');
  assert.match(app, /setInterval\(\(\)=>\{if\(live\|\|document\.visibilityState!=='visible'\)return;poll\(\);\},300000\)/,
    'the fallback poll is five minutes, stands down while the socket is live, and only while the app is visible');
>>>>>>> 6e2e184c (ci: the licence reminder job reads the route JSON, not just the status code (#914))
  assert.doesNotMatch(app, /backgroundTick/, 'the background poller is gone');
  assert.doesNotMatch(app, /poll\(\);\},15000\)/, 'no fifteen-second poller is left');
});

test('returning to the tab and the Refresh button still fetch at once', () => {
  assert.match(app, /window\.addEventListener\('focus',onFocus\)/, 'a focused tab polls immediately');
  assert.match(app, /document\.addEventListener\('visibilitychange',onFocus\)/, 'coming back to the app polls immediately');
});

// The status shape still costs 6,769 bytes of rows a poll. The minute tick now asks the
// club's revision first and stops when it has not moved, so an idle app costs one tiny
// request instead of that read, while a real change still arrives within the same minute.
test('the minute poll asks for the revision before it pulls the status shape', () => {
  const probe = app.indexOf("member-portal?revision=1");
  const status = app.indexOf("member-portal?status=1");
  assert.ok(probe > 0, 'the poll asks for the club revision');
  assert.ok(status > probe, 'the status read comes after the revision probe, never before');
  assert.match(app, /idleTicks\.current=\(idleTicks\.current\+1\)%5/, 'a full status read still happens every fifth tick');
  assert.match(app, /if\(seen\.revision===lastRevision\.current\)return;/, 'an unchanged revision ends the tick without a status read');
});

test('the portal answers the revision question from one row and no payload', () => {
  const route = readFileSync(new URL('../app/api/member-portal/route.ts', import.meta.url), 'utf8');
  const lib = readFileSync(new URL('../app/lib/club-revision.ts', import.meta.url), 'utf8');
  assert.match(route, /searchParams\.get\('revision'\)==='1'/, 'the route answers ?revision=1');
  assert.match(lib, /SELECT revision FROM gymos\.gym_states WHERE user_id=\$1/, 'the revision read selects one column of one row');
  const sql=/'(SELECT revision[^']*)'/.exec(lib)?.[1] ?? '';
  assert.ok(sql, 'the revision statement is findable');
  assert.doesNotMatch(sql, /payload/, 'the revision read never touches the state payload');
});
