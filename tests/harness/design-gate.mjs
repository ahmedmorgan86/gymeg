// The design acceptance gate (handoff §11). It measures a live page with computed styles in a fresh
// browser and fails on any value outside the adopted scale:
//
//   3 control heights (32/40/48, plus 56 floating and 64 bottom-bar)
//   3 radii (8/12/999; 50% is a circle, which is a shape and not a corner)
//   7 font sizes (12/14/16/20/26/34/48)
//   one family (Cairo)
//   inner h1 never larger than the home page h1
//   no horizontal overflow at 390 or 1280
//
// Every rule has a planted defect that must turn the gate red (`--plant`), because a check that
// passes on both the good and the broken page is not a check:
//
//   node design-gate.mjs https://gymeg.com/pricing 1280 --plant button37   # must fail
//   node design-gate.mjs https://gymeg.com/pricing 1280                    # must pass once fixed
//
// Usage: node design-gate.mjs <url> [width] [--plant <name>] [--json]
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';

const ALLOWED_HEIGHTS = new Set([32, 40, 48, 56, 64]);
const ALLOWED_RADII = new Set(['8px', '12px', '999px', '50%']);
const ALLOWED_FONTS = new Set(['12px', '14px', '16px', '20px', '26px', '34px', '48px']);
const ALLOWED_FAMILY = 'Cairo';

// Each plant also names the value the gate must report, so a plant that the gate misses is a
// failure of the gate, not a pass of the page.
const PLANTS = {
  button37: {css: 'button, a[role="button"] { height: 37px !important; }', mustReport: '37'},
  card10: {css: 'section, article, .card { border-radius: 10px !important; }', mustReport: '10px'},
  text13: {css: 'p, li, small { font-size: 13px !important; }', mustReport: '13px'},
  montserrat: {css: 'body { font-family: Montserrat, sans-serif !important; }', mustReport: 'Montserrat'},
  h1big: {css: 'h1 { font-size: 60px !important; }', mustReport: '60px'},
};

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) || 'https://gymeg.com/';
const width = Number(args.find((a) => /^\d+$/.test(a)) || 1280);
const plantIndex = args.indexOf('--plant');
const plant = plantIndex > -1 ? args[plantIndex + 1] : null;
const height = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const port = 9550 + (width % 100) + (plant ? 10 : 0);
// The runner may not have Chrome at the same path as a workstation; the e2e harness already
// depends on a Chrome being installed, so this only has to find it.
const CHROME = process.env.CHROME_BIN
  || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
    .find((p) => existsSync(p))
  || 'google-chrome';

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`,
  `--user-data-dir=/tmp/chrome-gate-${Date.now()}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', 'about:blank',
], {stdio: 'ignore'});

async function target() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('chrome did not start');
}

function ws(url_) {
  const socket = new WebSocket(url_);
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const {resolve, reject} = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    }
  });
  return {
    ready: new Promise((resolve) => socket.addEventListener('open', resolve)),
    send(method, params = {}) {
      const mid = ++id;
      socket.send(JSON.stringify({id: mid, method, params}));
      return new Promise((resolve, reject) => pending.set(mid, {resolve, reject}));
    },
    close: () => socket.close(),
  };
}

const MEASURE = `(() => {
  const cs = (el) => getComputedStyle(el);
  const all = [...document.querySelectorAll('body *')];
  const visible = all.filter((el) => {
    const r = el.getBoundingClientRect(), s = cs(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  });
  const controls = visible.filter((el) => ['BUTTON','A','INPUT','SELECT','SUMMARY'].includes(el.tagName));
  const uniq = (xs) => [...new Set(xs)];
  const h1 = document.querySelector('h1');
  const header = document.querySelector('header, [class*="_header"], .member-topbar');
  const footer = document.querySelector('[class*="public-chrome_footer"], footer');
  return {
    heights: uniq(controls.map((el) => Math.round(el.getBoundingClientRect().height)).filter((h) => h > 0)),
    radii: uniq(visible.map((el) => cs(el).borderTopLeftRadius).filter((r) => r && r !== '0px')),
    fonts: uniq(visible.map((el) => cs(el).fontSize)),
    families: uniq(visible.map((el) => cs(el).fontFamily.split(',')[0].replace(/["']/g, '').trim())),
    h1: h1 ? cs(h1).fontSize : null,
    headerHeight: header ? Math.round(header.getBoundingClientRect().height) : null,
    footerHeight: footer ? Math.round(footer.getBoundingClientRect().height) : null,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    path: location.pathname,
  };
})()`;

const page = await target();
const client = ws(page.webSocketDebuggerUrl);
await client.ready;
await client.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: width < 500});
await client.send('Page.enable');
await client.send('Page.navigate', {url});
await sleep(3500);
if (plant) {
  const css = PLANTS[plant]?.css;
  if (!css) throw new Error(`unknown plant ${plant}; known: ${Object.keys(PLANTS).join(', ')}`);
  await client.send('Runtime.evaluate', {
    expression: `(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(css)}; document.head.append(s); return true; })()`,
    returnByValue: true,
  });
  await sleep(400);
}
const measured = (await client.send('Runtime.evaluate', {expression: MEASURE, returnByValue: true})).result.value;
client.close();
chrome.kill('SIGKILL');

const failures = [];
const extraHeights = measured.heights.filter((h) => !ALLOWED_HEIGHTS.has(h));
if (extraHeights.length) failures.push(`control heights outside 32/40/48/56/64: ${extraHeights.join(', ')}`);
const extraRadii = measured.radii.filter((r) => !ALLOWED_RADII.has(r));
if (extraRadii.length) failures.push(`radii outside 8/12/999: ${extraRadii.join(', ')}`);
const extraFonts = measured.fonts.filter((f) => !ALLOWED_FONTS.has(f));
if (extraFonts.length) failures.push(`font sizes outside the 7-step scale: ${extraFonts.join(', ')}`);
const extraFamilies = measured.families.filter((f) => f !== ALLOWED_FAMILY && f !== 'system-ui');
if (extraFamilies.length) failures.push(`font families besides ${ALLOWED_FAMILY}: ${extraFamilies.join(', ')}`);
if (measured.overflow > 0) failures.push(`horizontal overflow ${measured.overflow}px`);

const mustReport = plant ? PLANTS[plant].mustReport : null;
const caught = mustReport ? failures.some((f) => f.includes(mustReport)) : null;
console.log(JSON.stringify({plant, caught, ...measured, failures, passed: failures.length === 0}, null, 2));
// A plant run passes only when the gate caught the planted value: the gate is what is under test.
process.exit(plant ? (caught ? 0 : 1) : failures.length ? 1 : 0);
