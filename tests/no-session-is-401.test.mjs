import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// The routes that used to answer a missing session with 403 "forbidden", which reads as "you are
// not allowed" to a person whose cookie simply expired. On 23 December that cost a verifier an
// hour chasing a permission bug that was a dead token.
const ROUTES = [
  '../app/api/device-credentials/route.ts',
  '../app/api/face/route.ts',
  '../app/api/member-access/route.ts',
  '../app/api/member-code/route.ts',
  '../app/api/member-portal/route.ts',
  '../app/api/reports/export/route.ts',
  '../app/api/sms-dispatch/route.ts',
  '../app/api/sms-settings/route.ts',
  '../app/api/team/route.ts',
];

test('no session is 401 auth, and the role check after it is still 403 forbidden', () => {
  for (const path of ROUTES) {
    const source = read(path);
    const missing = source.indexOf('if(!ctx)');
    assert.ok(missing >= 0, `${path}: the missing session is its own branch`);
    assert.match(source.slice(missing, missing + 80), /\{error:'auth'\},401\)/, `${path}: a missing session answers auth/401`);
    const forbidden = source.indexOf("'forbidden'},403");
    assert.ok(forbidden > missing, `${path}: the 401 comes before any 403`);
    // The 403 must still exist: a signed-in person without the role is a different fact.
    assert.ok(forbidden > 0, `${path}: the role refusal is kept`);
  }
});

test('no route still folds a missing session into forbidden', () => {
  for (const path of ROUTES) {
    const source = read(path);
    assert.doesNotMatch(source, /if\(!ctx\|\|/, `${path}: !ctx is never OR-ed into another check`);
  }
});

test('the report screen tells a dead session apart from a bad report', () => {
  const preview = read('../app/report-preview.tsx');
  // A JSON error body carrying `auth` is the session, not the period or the data.
  assert.match(preview, /code==='auth'\|\|code==='unauthenticated'\?'expired':'other'/);
  assert.match(preview, /failure==='expired'/);
  assert.match(preview, /انتهت جلستك\. سجّل الدخول من جديد لعرض التقرير\./);
  assert.match(preview, /Your session ended\. Sign in again to open the report\./);
  assert.match(preview, /href="\/sign-in"/, 'the screen offers the way back in');
  // And the old sentence is still there for the failures it actually describes.
  assert.match(preview, /تعذر تجهيز التقرير\./);
  assert.doesNotMatch(preview, /disabled=\{!ready\|\|failed\}/, 'the print button follows the new state');
});
