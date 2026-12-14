import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, chmodSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

// The watchdog decides whether the WhatsApp send path is healthy from one HTTP answer.
// An answer that is not a health payload must be a failed run, never a healthy one:
// reading a 503 error body as "zero clubs, OK" is the failure this file exists to stop.
//
// curl is replaced by a stub that prints a fixed body and exits 0, so these cases test the
// script's own judgement rather than curl's.

const script = new URL('../scripts/whatsapp-outbox-watch.py', import.meta.url).pathname;

function run(body, {curlExit = 0} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'watch-'));
  const bin = join(dir, 'bin');
  const bodyFile = join(dir, 'body.txt');
  const tokenFile = join(dir, 'token');
  const stateFile = join(dir, 'state.json');
  writeFileSync(bodyFile, body);
  writeFileSync(tokenFile, 'test-token\n');
  spawnSync('mkdir', ['-p', bin]);
  const stub = join(bin, 'curl');
  writeFileSync(stub, `#!/bin/sh\ncat "${bodyFile}"\nexit ${curlExit}\n`);
  chmodSync(stub, 0o755);
  const out = spawnSync('python3', [script], {
    encoding: 'utf8',
    env: {...process.env, PATH: `${bin}:${process.env.PATH}`, CRON_TOKEN_FILE: tokenFile, STATE_FILE: stateFile, HEALTH_URL: 'http://stub.invalid/health'},
  });
  return {code: out.status, stdout: out.stdout ?? '', stderr: out.stderr ?? ''};
}

const pythonAvailable = spawnSync('python3', ['-c', 'print(1)'], {encoding: 'utf8'}).status === 0;

test('the watchdog runs an error body as a failure, not as a healthy path', {skip: !pythonAvailable && 'python3 not available'}, () => {
  const res = run('{"error":"unavailable","detail":"column o.created_at does not exist"}');
  assert.notEqual(res.code, 0, 'a 503 error body must not exit 0');
  assert.doesNotMatch(res.stdout, /^OK/m, 'an error body must never print OK');
  assert.match(res.stderr, /unexpected answer/, 'the run says what it got instead of a health payload');
});

test('the watchdog runs a 200 without checked_at as a failure', {skip: !pythonAvailable && 'python3 not available'}, () => {
  const res = run('{"clubs":[]}');
  assert.notEqual(res.code, 0, 'a payload with no checked_at is not a health payload');
  assert.doesNotMatch(res.stdout, /^OK/m);
});

test('the watchdog runs a healthy payload as a healthy path and prints the numbers', {skip: !pythonAvailable && 'python3 not available'}, () => {
  const body = JSON.stringify({
    checked_at: '2026-12-14T08:00:00Z',
    clubs: [{owner_id: 'owner-a', branch: 'main', session_status: 'CONNECTED', session_age_minutes: 2, pending: 0, oldest_pending_minutes: null, due_24h: 3, sent_24h: 2, failed_24h: 0, newest_failure_code: null}],
    plan_fallbacks: [],
  });
  const res = run(body);
  assert.equal(res.code, 0, res.stderr);
  assert.match(res.stdout, /^OK 2026-12-14T08:00:00Z clubs=1/);
  assert.match(res.stdout, /owner-a\/main/, 'the numbers the verdict was made on are printed');
});

test('the watchdog still fails when curl itself fails', {skip: !pythonAvailable && 'python3 not available'}, () => {
  const res = run('', {curlExit: 22});
  assert.notEqual(res.code, 0);
  assert.match(res.stderr, /request failed/);
});
