#!/usr/bin/env node
// Uptime watcher that runs on the WhatsApp host, so it can still reach the owner
// when the site itself is unreachable. It checks the public health endpoint and,
// after two bad checks in a row, sends one WhatsApp message to the owner's own
// number through the local WPPConnect session. Repeat alerts are throttled and a
// single recovery message follows when the site answers normally again.
//
// Env:
//   UPTIME_TARGET     health URL (default https://gymeg.com/api/health)
//   UPTIME_STATE      state file (default /var/lib/gymeg-uptime/state.json)
//   UPTIME_SLOW_MS    slow threshold in ms (default 5000)
//   UPTIME_THROTTLE_MINUTES  minimum gap between alerts (default 30)
//   WPP_URL           WPPConnect base (default http://127.0.0.1:21465)
//   WPP_SECRET_KEY    WPPConnect secret key
//   WPP_SESSION       session name to send from
//   UPTIME_ALERT_PHONE  recipient, digits only; the owner's own number
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {dirname} from 'node:path';

const TARGET = process.env.UPTIME_TARGET || 'https://gymeg.com/api/health';
const STATE_FILE = process.env.UPTIME_STATE || '/var/lib/gymeg-uptime/state.json';
const SLOW_MS = Number(process.env.UPTIME_SLOW_MS || 5000);
const THROTTLE_MS = Number(process.env.UPTIME_THROTTLE_MINUTES || 30) * 60000;
const WPP_URL = (process.env.WPP_URL || 'http://127.0.0.1:21465').replace(/\/+$/, '');
const WPP_SECRET = process.env.WPP_SECRET_KEY || '';
const SESSION = process.env.WPP_SESSION || '';
const PHONE = process.env.UPTIME_ALERT_PHONE || '201097905455';

const log = (msg) => console.log(`${new Date().toISOString()} ${msg}`);

function readState() {
  try { return JSON.parse(readFileSync(STATE_FILE, 'utf8')); } catch { return {fails: 0, alerting: false, lastAlertAt: 0}; }
}
function writeState(state) {
  try { mkdirSync(dirname(STATE_FILE), {recursive: true}); writeFileSync(STATE_FILE, JSON.stringify(state)); } catch (error) { log(`state write failed: ${error.message}`); }
}

async function check() {
  const started = Date.now();
  try {
    const res = await fetch(TARGET, {signal: AbortSignal.timeout(15000), headers: {'Cache-Control': 'no-store'}});
    const ms = Date.now() - started;
    return {ok: res.ok, status: res.status, ms};
  } catch (error) {
    return {ok: false, status: 0, ms: Date.now() - started, error: error.message};
  }
}

async function sendWhatsApp(text) {
  if (!WPP_SECRET || !SESSION) throw new Error('WPP_SECRET_KEY and WPP_SESSION are required to alert');
  const tokenRes = await fetch(`${WPP_URL}/api/${encodeURIComponent(SESSION)}/${encodeURIComponent(WPP_SECRET)}/generate-token`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
  });
  if (!tokenRes.ok) throw new Error(`generate-token HTTP ${tokenRes.status}`);
  const token = (await tokenRes.json())?.token;
  if (!token) throw new Error('generate-token returned no token');
  const res = await fetch(`${WPP_URL}/api/${encodeURIComponent(SESSION)}/send-message`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`},
    body: JSON.stringify({phone: PHONE, message: text, isGroup: false}),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`send-message HTTP ${res.status}`);
}

const state = readState();
const result = await check();
log(`check ${TARGET} -> ${result.status} in ${result.ms}ms${result.error ? ` (${result.error})` : ''}`);

const slow = result.ok && result.ms >= SLOW_MS;
const bad = !result.ok || slow;

if (bad) {
  state.fails = Number(state.fails || 0) + 1;
  log(`bad check ${state.fails}/2`);
  if (state.fails >= 2) {
    const due = Date.now() - Number(state.lastAlertAt || 0) >= THROTTLE_MS;
    if (!due) {
      log('alert throttled');
    } else {
      const seconds = (result.ms / 1000).toFixed(1);
      const text = slow
        ? `تنبيه: موقع GymEG بطيء الآن (${seconds}s). / GymEG is slow right now (${seconds}s).`
        : 'تنبيه: موقع GymEG لا يستجيب الآن. / GymEG is not responding right now.';
      try {
        await sendWhatsApp(text);
        state.alerting = true;
        state.lastAlertAt = Date.now();
        log('alert sent');
      } catch (error) {
        log(`alert failed: ${error.message}`);
      }
    }
  }
} else {
  if (state.alerting) {
    try {
      await sendWhatsApp(`عاد موقع GymEG للعمل. / GymEG is back up (${(result.ms / 1000).toFixed(1)}s).`);
      log('recovery sent');
    } catch (error) {
      log(`recovery failed: ${error.message}`);
    }
  }
  state.fails = 0;
  state.alerting = false;
}

writeState(state);
