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

test('no app allows a Supabase host through its request interceptor', () => {
  // Sign-in moved to gymeg.com and no build loads a Supabase origin, so the allowlist that used
  // to name one now lets nothing through: a door nothing walks through is a door with no reason
  // to stay open, and this pins it shut.
  for (const file of [
    'mobile-android/management/src/com/pushtorq/management/MainActivity.java',
    'android-support/src/com/gymos/support/MainActivity.java',
  ]) {
    const source = readFileSync(join(root, file), 'utf8');
    assert.match(source, /private static boolean authResource\(Uri u\)\{return false;\}/, file + ' lets no external host through');
    assert.ok(!/supabase\.co/.test(source), file + ' names no Supabase host');
  }
  // The build config that fed the old allowlist is gone with it.
  assert.ok(!readFileSync(join(root, 'android-support/build.gradle'), 'utf8').includes('SUPABASE_HOST'), 'the support build no longer defines a Supabase host');
});
