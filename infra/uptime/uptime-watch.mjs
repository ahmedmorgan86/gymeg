#!/usr/bin/env node
// Uptime watcher that runs on the WhatsApp host, so it can still reach the owner
// when the site itself is unreachable. It checks the public pages and, after two
// bad checks in a row, sends one WhatsApp message to the owner's own number
// through the local WPPConnect session. Repeat alerts are throttled and a single
// recovery message follows when the site answers normally again.
//
// It checks real pages and not only the API on purpose: on 16 Dec five paths
// (/windows-install, /guides/windows, /mobile/management, a management APK and
// /management-install) answered 502 for a couple of minutes while /api/health
// stayed 200, and nothing noticed. A monitor that watches one endpoint cannot
// see an origin that is half up.
//
// Env:
//   UPTIME_BASE       site origin (default https://gymeg.com)
//   UPTIME_PATHS      comma-separated paths to check (default the five below)
//   UPTIME_TARGET     one full URL, overrides UPTIME_BASE/UPTIME_PATHS (used by tests)
//   UPTIME_STATE      state file (default /var/lib/gymeg-uptime/state.json)
//   UPTIME_SLOW_MS    slow threshold in ms (default 5000)
//   UPTIME_THROTTLE_MINUTES  minimum gap between alerts (default 30)
//   WPP_URL           WPPConnect base (default http://127.0.0.1:21465)
//   WPP_SECRET_KEY    WPPConnect secret key
//   WPP_SESSION       session name to send from
//   UPTIME_ALERT_PHONE  recipient, digits only; the owner's own number
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {decideNext} from './state.mjs';

const BASE = process.env.UPTIME_BASE || 'https://gymeg.com';
const PATHS = (process.env.UPTIME_PATHS || '/api/health,/,/sign-in,/downloads,/guides/windows')
  .split(',')
  .map((path) => path.trim())
  .filter(Boolean);
const TARGETS = process.env.UPTIME_TARGET ? [process.env.UPTIME_TARGET] : PATHS.map((path) => new URL(path, BASE).toString());
// The latch has to outlive the process AND the container: it is the only thing that stops a
// healthy run from announcing a recovery nobody was waiting for. The runner copies this file
// in from /var/lib/gymeg-uptime on the host and back out after the run, so a recreated
// container starts from the real state instead of an empty one. Do not move it back to /tmp.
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

// A page is up when it answers below 400. A redirect is a page working, not a page
// failing: /mobile/management answers 307 on the way to the store listing.
async function checkOne(url) {
  const started = Date.now();
  const path = new URL(url).pathname;
  try {
    const res = await fetch(url, {signal: AbortSignal.timeout(15000), headers: {'Cache-Control': 'no-store'}, redirect: 'manual'});
    const ms = Date.now() - started;
    return {path, url, ok: res.status < 400, status: res.status, ms};
  } catch (error) {
    return {path, url, ok: false, status: 0, ms: Date.now() - started, error: error.message};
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
const results = [];
for (const url of TARGETS) results.push(await checkOne(url));
for (const r of results) log(`check ${r.path} -> ${r.status} in ${r.ms}ms${r.error ? ` (${r.error})` : ''}`);

const failed = results.filter((r) => !r.ok);
const slowest = results.reduce((a, b) => (b.ms > a.ms ? b : a), results[0]);
const slow = failed.length === 0 && slowest.ms >= SLOW_MS;
const bad = failed.length > 0 || slow;

const decision = decideNext(state, {bad, now: Date.now(), throttleMs: THROTTLE_MS});
if (bad) log(`bad check ${decision.state.fails}/2`);

if (bad) {
  if (decision.action === 'alert') {
    {
      const named = failed.map((r) => `${r.path} ${r.status || 'no answer'}`).join(', ');
      const text = failed.length
        ? `تنبيه: صفحات على موقع GymEG مش بتستجيب: ${named}. / GymEG pages failing: ${named}.`
        : `تنبيه: موقع GymEG بطيء الآن (${(slowest.ms / 1000).toFixed(1)}s على ${slowest.path}). / GymEG is slow right now (${(slowest.ms / 1000).toFixed(1)}s on ${slowest.path}).`;
      try {
        await sendWhatsApp(text);
        log('alert sent');
      } catch (error) {
        // Nothing was said, so the latch must not claim it was: keep alerting off and let the
        // next bad cycle try again.
        decision.state.alerting = false;
        decision.state.lastAlertAt = Number(state.lastAlertAt || 0);
        log(`alert failed: ${error.message}`);
      }
    }
  } else if (decision.action === 'none' && decision.state.alerting) {
    log('already alerting, staying quiet');
  } else if (decision.action === 'none') {
    log('alert not due yet');
  }
} else {
  if (decision.action === 'recover') {
    try {
      await sendWhatsApp(`عاد موقع GymEG للعمل. / GymEG is back up (${results.length} pages, slowest ${(slowest.ms / 1000).toFixed(1)}s).`);
      log('recovery sent');
    } catch (error) {
      // Keep the latch closed so the next healthy run tries the recovery again.
      decision.state.alerting = true;
      log(`recovery failed: ${error.message}`);
    }
  }
}

writeState(decision.state);
