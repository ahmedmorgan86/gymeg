// The WhatsApp watch in deploy/standby-refresh.sh, exercised against a stub docker, a stub
// psql and a stub curl.
//
// Changed 16 Dec 2026, with the parent's approval, because the contract itself changed and the
// old test asserted the opposite. Until then this file tested a guard that started a stopped
// bridge and restarted a running one whose session had died, at most three times an hour. A
// restart cannot repair a dead WhatsApp session (that needs a QR scan from the owner) and it can
// cost the session, so the guard was replaced on purpose by a watch that never starts, restarts
// or re-pairs anything: it tells a person, on the same Telegram channel as the watchdog, once
// when the picture breaks, at most once per cooldown while it stays broken, and once when it
// clears. A branch that never connected is not reported at all.
//
// What is asserted now: no start, restart or re-pair anywhere in the script; one alert naming
// the club, the branch, the state and the age; the cooldown; the recovery line; and silence for
// a never-connected branch.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync, chmodSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const script = readFileSync(new URL('../deploy/standby-refresh.sh', import.meta.url), 'utf8');
const start = script.indexOf('# --- WhatsApp stack watch');
const end = script.indexOf('# Refuse to deploy when the app would come up on the wrong database');
if (start < 0 || end < 0) throw new Error('the WhatsApp watch block is not in standby-refresh.sh');
const watch = script.slice(start, end);

const DOCKER = `#!/bin/bash
echo "docker $*" >> "$T/calls"
case "$1" in
  inspect) cat "$T/state_$4" 2>/dev/null || echo missing ;;
  exec) cat "$T/sessions" 2>/dev/null ;;
esac
`;

const CURL = `#!/bin/bash
echo "curl $*" >> "$T/calls"
printf '%s\\n' "$*" >> "$T/telegram"
echo '{"ok":true}'
`;

function harness({bridge = 'running', worker = 'running', sessions = '', state = '', cooldown = 60} = {}) {
  const t = mkdtempSync(join(tmpdir(), 'watch-'));
  mkdirSync(join(t, 'bin'));
  mkdirSync(join(t, 'root'));
  writeFileSync(join(t, 'bin', 'docker'), DOCKER);
  writeFileSync(join(t, 'bin', 'curl'), CURL);
  chmodSync(join(t, 'bin', 'docker'), 0o755);
  chmodSync(join(t, 'bin', 'curl'), 0o755);
  if (bridge) writeFileSync(join(t, 'state_gymeg-wppconnect'), bridge + '\n');
  if (worker) writeFileSync(join(t, 'state_gymeg-wpp-worker'), worker + '\n');
  writeFileSync(join(t, 'sessions'), sessions);
  writeFileSync(join(t, 'root', 'runtime.env'), 'TELEGRAM_BOT_TOKEN=test-token\nTELEGRAM_CHAT_ID=test-chat\n');
  if (state) writeFileSync(join(t, 'root', 'wa-alert.state'), state);
  const run = spawnSync('bash', ['-c', `log(){ printf '%s\\n' "$*" >>"$LOG"; }\n${watch}\nexit "\${WA_STATUS:-0}"`], {
    env: {
      ...process.env,
      T: t,
      ROOT: join(t, 'root'),
      LOG: join(t, 'log'),
      WA_ALERT_COOLDOWN_MIN: String(cooldown),
      SESSION_STALE_MIN: '20',
      PATH: `${join(t, 'bin')}:${process.env.PATH}`,
    },
    encoding: 'utf8',
  });
  const read = (name) => {
    try { return readFileSync(join(t, name), 'utf8'); } catch { return ''; }
  };
  return {
    status: run.status,
    log: read('log'),
    calls: read('calls'),
    telegram: read('telegram'),
    state: read('root/wa-alert.state'),
    stderr: run.stderr,
  };
}

const connected = (club = 'Morgan Club', branch = 'main', age = 3, status = 'CONNECTED', err = '-') =>
  `${club}|${branch}|${status}|${age}|${err}\n`;

test('the script never starts, restarts or re-pairs the bridge', () => {
  // Comments are stripped first: the script explains in prose why it does not restart anything,
  // and that sentence must not read as a restart.
  const code = script.split('\n').filter(line => !line.trim().startsWith('#')).join('\n');
  assert.doesNotMatch(code, /docker\s+start\b/);
  assert.doesNotMatch(code, /docker\s+restart\b/);
  assert.doesNotMatch(code, /docker\s+unpause\b/);
  // "repair" is not "re-pair": match the operations, not the word inside the message text.
  assert.doesNotMatch(code, /\bunpair\b|\blogout\b|pairing_code|qr_code_request/i);
  assert.match(watch, /a restart cannot repair it/);
  assert.match(watch, /never restarts and never re-pairs/);
});

test('a healthy stack says nothing to anyone and stays green', () => {
  const r = harness({sessions: connected()});
  assert.equal(r.status, 0);
  assert.equal(r.telegram, '');
  assert.match(r.log, /wa-watch: healthy/);
});

test('a stopped bridge is reported once, never started', () => {
  const r = harness({bridge: 'exited', sessions: connected()});
  assert.equal(r.status, 1);
  assert.match(r.telegram, /GymEG WhatsApp needs a person/);
  assert.match(r.telegram, /gymeg-wppconnect is exited/);
  assert.match(r.telegram, /Nothing was restarted automatically/);
  assert.doesNotMatch(r.calls, /docker (start|restart)/);
});

test('a dead session is reported with the club, the branch, the state and the age', () => {
  const r = harness({sessions: connected('Morgan Club', 'main', 95, 'DISCONNECTED', 'browserclose')});
  assert.equal(r.status, 1);
  assert.match(r.telegram, /club Morgan Club, branch main: session DISCONNECTED, last connected 95 minutes ago, last error: browserclose/);
  assert.match(r.telegram, /A dead session needs a QR scan from the owner/);
});

test('the same picture inside the cooldown does not alert again', () => {
  const first = harness({bridge: 'exited', sessions: connected()});
  const second = harness({bridge: 'exited', sessions: connected(), state: first.state});
  assert.equal(second.status, 1);
  assert.equal(second.telegram, '');
  assert.match(second.log, /inside the 60m cooldown, not alerting again/);
});

test('a changed picture alerts even inside the cooldown', () => {
  const first = harness({bridge: 'exited', sessions: connected()});
  const second = harness({bridge: 'exited', worker: 'exited', sessions: connected(), state: first.state});
  assert.equal(second.status, 1);
  assert.match(second.telegram, /gymeg-wpp-worker is exited/);
});

test('recovery says one line and clears the state', () => {
  const broken = harness({bridge: 'exited', sessions: connected()});
  const fixed = harness({sessions: connected(), state: broken.state});
  assert.equal(fixed.status, 0);
  assert.match(fixed.telegram, /healthy again/);
  assert.equal(fixed.state, '');
});

test('a branch that never connected is not a fault and is never reported', () => {
  // The query only looks at sessions that have connected at least once, so an unpaired second
  // number cannot train everyone to ignore the channel.
  assert.match(watch, /last_connected_at IS NOT NULL/);
  const r = harness({sessions: ''});
  assert.equal(r.status, 0);
  assert.equal(r.telegram, '');
});

test('with no Telegram credentials the watch still reports and does not crash', () => {
  const t = harness({bridge: 'exited', sessions: connected()});
  assert.equal(t.status, 1);
  assert.match(t.log, /problems reported/);
});
