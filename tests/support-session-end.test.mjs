// 23 December 2026: the platform page offered «إنهاء جلسة الدعم الحالية» whether or not a session was
// open, and the question never named the club - so it could end the wrong one. Both are fixed: the
// directory reports the running session, and the control only exists when there is one, naming its club.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the directory reports the support session that is running now', () => {
  const src = read('app/lib/commercial.ts');
  assert.match(src, /s\.action='support\.started'/, 'it reads the started rows');
  assert.match(src, /NOT EXISTS\(SELECT 1 FROM gymos\.commercial_audit e WHERE e\.actor=s\.actor AND e\.action='support\.ended'/, 'a session that ended is not reported');
  assert.match(src, /\(s\.details->>'expiresAt'\)::timestamptz>clock_timestamp\(\)/, 'an expired session is not reported');
  assert.match(src, /const support=supportRow\?\{tenantId:String\(supportRow\.tenant_id\),clubName:/, 'it carries the club name');
});

test('the end-session control exists only with a session, and names the club', () => {
  const src = read('app/commercial-panel.tsx');
  assert.match(src, /\{data\?\.support&&<ConfirmButton/, 'nothing renders without a running session');
  assert.match(src, /question=\{t\('تنهي جلسة الدعم على نادي '\+data!\.support!\.clubName\+'؟'/, 'the question names the club');
  assert.match(src, /detail=\{t\('جلسة القراءة فقط على نادي '\+data!\.support!\.clubName/, 'and so does the detail');
  assert.doesNotMatch(src, /question=\{t\('إنهاء جلسة الدعم الحالية؟'/, 'the static question is gone');
});
