// The retired Supabase project frsstuqstutbflkaffcx no longer resolves, and a WebView
// allowlist that still names it is a host nobody can reason about: either it is dead (so the
// entry does nothing) or, worse, someone else could claim it. The shipped apps must name the
// project the site actually runs on, and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const STALE = 'frsstuqstutbflkaffcx';
const LIVE = 'aynycpumwcopbnkbkqhr';
const dirs = ['mobile-android', 'android-support', 'android-management'];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(java|xml|gradle|json|ps1)$/.test(name)) out.push(full);
  }
  return out;
}

test('no app source names the retired Supabase project', () => {
  const offenders = [];
  for (const d of dirs) {
    let files;
    try { files = walk(join(root, d)); } catch { continue; }
    for (const file of files) {
      // A comment that explains why the host changed is history worth keeping; a string
      // literal that still names it is a live allowlist entry.
      const live = readFileSync(file, 'utf8').split('\n').filter((line) => !/^\s*(\/\/|\*|#)/.test(line)).join('\n');
      if (live.includes(STALE)) offenders.push(file.slice(root.length + 1));
    }
  }
  assert.deepEqual(offenders, [], 'these files still name ' + STALE);
});

test('the app that allows an auth host allows the live project', () => {
  const source = readFileSync(join(root, 'mobile-android/management/src/com/pushtorq/management/MainActivity.java'), 'utf8');
  const match = /"([a-z0-9]+)\.supabase\.co"/.exec(source);
  assert.ok(match, 'the management app still restricts its auth navigation to one Supabase host');
  assert.equal(match[1], LIVE, 'the allowed host is the project the site runs on');
});
