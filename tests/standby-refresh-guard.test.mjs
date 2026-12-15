// The container guard in deploy/standby-refresh.sh, exercised against a stub docker and
// a stub health endpoint. The guard is the part of the deploy path that can bring the
// WhatsApp bridge back, so its decisions are tested rather than assumed: start what is
// not running, restart what is running with a dead session, never restart in a loop, and
// stop entirely once only a QR scan can help.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync, chmodSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const script = readFileSync(new URL('../deploy/standby-refresh.sh', import.meta.url), 'utf8');
const start = script.indexOf('# --- WhatsApp stack guard');
const end = script.indexOf('mkdir -p "$REL"');
if (start < 0 || end < 0) throw new Error('the guard block is not in standby-refresh.sh');
const guard = script.slice(start, end);

const DOCKER = `#!/bin/bash
echo "docker $*" >> "$T/calls"
case "$1" in
  inspect) cat "$T/state_$4" 2>/dev/null || echo missing ;;
  start|restart) echo running > "$T/state_$2" ;;
esac
`;

const CURL = `#!/bin/bash
echo "curl $*" >> "$T/calls"
cat "$T/health" 2>/dev/null || exit 22
`;

function harness({bridge = 'running', worker = 'running', age = '3', history = [], qr = false, token = true}) {
  const t = mkdtempSync(join(tmpdir(), 'guard-'));
  mkdirSync(join(t, 'bin'));
  mkdirSync(join(t, 'root'));
  writeFileSync(join(t, 'bin', 'docker'), DOCKER);
  writeFileSync(join(t, 'bin', 'curl'), CURL);
  chmodSync(join(t, 'bin', 'docker'), 0o755);
  chmodSync(join(t, 'bin', 'curl'), 0o755);
  if (bridge) writeFileSync(join(t, 'state_gymeg-wppconnect'), bridge + '\n');
  if (worker) writeFileSync(join(t, 'state_gymeg-wpp-worker'), worker + '\n');
  writeFileSync(join(t, 'health'), JSON.stringify({clubs: [{session_age_minutes: String(age)}]}));
  if (token) writeFileSync(join(t, 'token'), 'test-token\n');
  if (history.length) writeFileSync(join(t, 'root', 'container-guard.state'), history.join('\n') + '\n');
  if (qr) writeFileSync(join(t, 'root', 'container-guard.state.qr'), '');
  const run = spawnSync('bash', ['-c', `log(){ printf '%s\\n' "$*" >>"$LOG"; }\n${guard}\nexit "$GUARD_STATUS"`], {
    env: {
      ...process.env,
      T: t,
      ROOT: join(t, 'root'),
      LOG: join(t, 'log'),
      CRON_TOKEN_FILE: join(t, 'token'),
      GUARD_START_WAIT: '0',
      GUARD_RESTART_WAIT: '0',
      PATH: `${join(t, 'bin')}:${process.env.PATH}`,
    },
    encoding: 'utf8',
  });
  const read = (name) => {
    try { return readFileSync(join(t, name), 'utf8'); } catch { return ''; }
  };
  return {status: run.status, log: read('log'), calls: read('calls'), dir: t, exists: (n) => {
    try { readFileSync(join(t, 'root', n)); return true; } catch { return false; }
  }};
}

test('a bridge that is not running is started, and a healthy session leaves the pass green', () => {
  const r = harness({bridge: 'exited', worker: 'running', age: '3'});
  assert.equal(r.status, 0);
  assert.match(r.calls, /docker start gymeg-wppconnect/);
  assert.match(r.log, /gymeg-wppconnect exited -> docker start/);
  assert.match(r.log, /session age 3m, healthy/);
});

test('a running bridge with a dead session is restarted once', () => {
  const r = harness({age: '90'});
  assert.match(r.calls, /docker restart gymeg-wppconnect/);
  assert.match(r.log, /session age 90m -> docker restart/);
  assert.match(r.log, /the next tick judges whether it came back/);
});

test('the cooldown blocks a second restart and reports failure', () => {
  const now = Math.floor(Date.now() / 1000);
  const r = harness({age: '90', history: [now - 300]});
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.calls, /docker restart/);
  assert.match(r.log, /inside the 30m cooldown/);
});

test('after three restarts in an hour the guard stops and marks the session as needing a QR', () => {
  const now = Math.floor(Date.now() / 1000);
  const r = harness({age: '90', history: [now - 600, now - 1200, now - 1800]});
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.calls, /docker restart/);
  assert.match(r.log, /giving up and marking needs QR/);
  assert.ok(r.exists('container-guard.state.qr'));
});

test('an existing needs-QR marker stops further restarts', () => {
  const r = harness({age: '90', qr: true});
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.calls, /docker restart/);
  assert.match(r.log, /needs QR pairing; not restarting again/);
});

test('a fresh session clears the needs-QR marker', () => {
  const r = harness({age: '2', qr: true});
  assert.equal(r.status, 0);
  assert.equal(r.exists('container-guard.state.qr'), false);
});

test('a missing worker container fails the pass even when the session is healthy', () => {
  const r = harness({worker: null, age: '2'});
  assert.equal(r.status, 1);
  assert.match(r.log, /gymeg-wpp-worker MISSING on this box/);
});

test('an unreadable health endpoint is logged and does not restart anything', () => {
  const r = harness({age: '90', token: false});
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.calls, /docker restart/);
  assert.match(r.log, /session age unavailable/);
});
