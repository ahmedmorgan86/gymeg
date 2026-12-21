// Browser proof for the six-box PIN entry (app/member/pin-boxes.tsx).
// It mounts the real component and drives it the way a person does: typing, pasting,
// backspacing, a rejected code, a phone-sized screen and a screen reader's view of the
// accessibility tree. Every check prints PASS/FAIL and the run exits non-zero on a failure.
//
// Run: node tests/pin-boxes.browser.mjs
// Deps (esbuild, puppeteer-core) are resolved from HARNESS_DEPS, default /tmp/deps/.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const req = createRequire(process.env.HARNESS_DEPS || '/tmp/deps/');
const esbuild = req('esbuild');
const puppeteer = req('puppeteer-core');

const root = process.cwd();
const css = ['app/globals.css', 'app/member/member-design.css']
  .map((f) => readFileSync(path.join(root, f), 'utf8'))
  .join('\n');

const page = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import PinBoxes from './app/member/pin-boxes';

const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ar';
const ar = lang === 'ar';

function App() {
  const [error, setError] = React.useState(null);
  const [value, setValue] = React.useState('');
  const [complete, setComplete] = React.useState('');
  globalThis.__pin = {
    reject: (m) => setError(m),
    clearError: () => setError(null),
    value: () => value,
    complete: () => complete,
  };
  return (
    <div className="member-mobile-app" dir={ar ? 'rtl' : 'ltr'} lang={lang}>
      <form className="member-login" onSubmit={(e) => e.preventDefault()}>
        <PinBoxes
          ar={ar}
          label={ar ? 'الرقم السري' : 'PIN'}
          autoComplete="current-password"
          error={error}
          onChange={(v) => { setValue(v); if (v.length < 6) setComplete(''); }}
          onComplete={(v) => setComplete(v)}
        />
        <output id="value">{value}</output>
        <output id="complete">{complete}</output>
      </form>
    </div>
  );
}
createRoot(document.getElementById('r')).render(React.createElement(App));
`;

const built = await esbuild.build({
  stdin: {contents: page, resolveDir: root, loader: 'tsx', sourcefile: 'pin-proof.tsx'},
  bundle: true,
  write: false,
  format: 'iife',
  jsx: 'automatic',
  target: 'chrome120',
  define: {'process.env.NODE_ENV': '"production"'},
  logLevel: 'error',
});
const js = built.outputFiles.filter((f) => f.path.endsWith('.js')).map((f) => f.text).join('\n') || built.outputFiles[0].text;

const server = http.createServer((rq, rs) => {
  if (rq.url === '/app.js') {
    rs.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'});
    return rs.end(js);
  }
  rs.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
  rs.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><style>output{position:absolute;left:-9999px;top:0}</style><body><div id="r"></div><script>window.process={env:{}}</script><script src="/app.js"></script>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-gpu'],
  headless: 'new',
});


// The sign-in screen: the real member app with the PIN boxes wired to the session call.
// A wrong code is answered 401 and must shake, clear and say why; the right one signs in.
const signInPage = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import MemberApp from './app/member/member-app';
import {memberPreview} from './app/lib/member-preview';

const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ar';
localStorage.setItem('gymos.language', lang);
const json = (status, body) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
const state = {pins: [], portalCalls: 0, signedIn: false};
globalThis.__signin = state;
window.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('/api/member-session')) {
    const body = JSON.parse(opts.body || '{}');
    state.pins.push(body.pin);
    if (body.pin === '123456') { state.signedIn = true; return json(200, {}); }
    return json(401, {error: 'auth'});
  }
  if (u.startsWith('/api/member-portal')) {
    state.portalCalls++;
    return state.signedIn ? json(200, memberPreview(new Date().toISOString())) : json(401, {error: 'auth'});
  }
  if (u.startsWith('/api/member-messages-seen')) return json(200, {});
  return json(404, {});
};
createRoot(document.getElementById('r')).render(React.createElement(MemberApp, {}));
`;

async function buildAndServe(source, name) {
  const built = await esbuild.build({
    stdin: {contents: source, resolveDir: root, loader: 'tsx', sourcefile: name},
    bundle: true,
    write: false,
    outdir: '/tmp/gymeg-signin-build',
    format: 'iife',
    jsx: 'automatic',
    target: 'chrome120',
    define: {'process.env.NODE_ENV': '"production"'},
    alias: {'next/image': path.join(root, 'tests/browser-img-stub.tsx')},
    loader: {'.css': 'css', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl', '.webp': 'dataurl', '.gif': 'dataurl'},
    logLevel: 'error',
  });
  const js = built.outputFiles.filter((f) => f.path.endsWith('.js')).map((f) => f.text).join('\n');
  const sheet = built.outputFiles.filter((f) => f.path.endsWith('.css')).map((f) => f.text).join('\n');
  const srv = http.createServer((rq, rs) => {
    if (rq.url === '/app.js') {
      rs.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'});
      return rs.end(js);
    }
    rs.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
    rs.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><style>${sheet}</style><body><div id="r"></div><script>window.process={env:{}}</script><script src="/app.js"></script>`);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return {url: `http://127.0.0.1:${srv.address().port}/`, close: () => new Promise((r) => srv.close(r))};
}

async function signInPhase() {
  const srv = await buildAndServe(signInPage, 'signin-proof.tsx');
  try {
    for (const lang of ['ar', 'en']) {
      const tab = await browser.newPage();
      await tab.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true});
      const errors = [];
      tab.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e).slice(0, 300)); });
      await tab.goto(`${srv.url}?lang=${lang}`);
      const tag = `[sign-in ${lang}]`;
      const rendered = await tab.waitForSelector('.member-login .pin-box', {timeout: 6000}).then(() => true).catch(() => false);
      check(`${tag} the sign-in screen is six PIN boxes, not one field`, rendered);
      if (!rendered) { await tab.close(); continue; }

      await tab.type('input[name=phone]', '01000000000');
      await tab.click('.member-login .pin-box');
      await tab.keyboard.type('111111');
      await tab.click('.member-login form button.primary');
      const alerted = await tab.waitForSelector('.member-login [role=alert]', {timeout: 6000}).then(() => true).catch(() => false);
      check(`${tag} a wrong code shows the reason`, alerted);
      const left = await tab.$$eval('.member-login .pin-box', (els) => els.map((e) => e.value).join(''));
      check(`${tag} the wrong code leaves no digits behind`, left === '', left);
      check(`${tag} focus returns to the first box`, (await tab.evaluate(() => [...document.querySelectorAll('.member-login .pin-box')].indexOf(document.activeElement))) === 0);
      const shake = await tab.$eval('.member-login .pin-boxes-row', (e) => getComputedStyle(e).animationName).catch(() => '');
      check(`${tag} the row shakes`, /pin-shake/.test(shake), shake);
      const sentWrong = await tab.evaluate(() => globalThis.__signin.pins.at(-1));
      check(`${tag} the six typed digits went to the session call`, sentWrong === '111111', String(sentWrong));
      await tab.screenshot({path: `/downloads/pin-signin-${lang}-wrong.png`});

      await tab.click('.member-login .pin-box');
      await tab.keyboard.type('123456');
      await tab.click('.member-login form button.primary');
      const signedIn = await tab.waitForSelector('.member-hero', {timeout: 20000}).then(() => true).catch(() => false);
      check(`${tag} a correct code signs in`, signedIn);
      check(`${tag} the session call carried the typed code`, (await tab.evaluate(() => globalThis.__signin.pins.at(-1))) === '123456');
      check(`${tag} the member portal was loaded after sign-in`, (await tab.evaluate(() => globalThis.__signin.portalCalls)) >= 2);
      check(`${tag} the sign-in form is gone`, (await tab.$('.member-login')) === null);
      await tab.screenshot({path: `/downloads/pin-signin-${lang}-signed-in.png`});
      check(`${tag} no page errors`, errors.length === 0, errors.join('; '));
      await tab.close();
    }
  } finally {
    await srv.close();
  }
}


// The change-PIN form: a wrong current PIN must shake and clear that field, not only print a line.
const changePinPage = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import MemberPinForm from './app/member/member-pin-form';
const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ar';
window.fetch = async (url) => {
  if (String(url).startsWith('/api/member-pin')) {
    return new Response(JSON.stringify({error: 'auth'}), {status: 401, headers: {'content-type': 'application/json'}});
  }
  return new Response('{}', {status: 404});
};
createRoot(document.getElementById('r')).render(
  React.createElement('div', {className: 'member-mobile-app', dir: lang === 'ar' ? 'rtl' : 'ltr', lang, style: {
    // The member app sets these tokens on its own <main>; the form alone would draw a white
    // label on a transparent button without them.
    '--pt-primary': '#7955f6', '--pt-electric': '#a855f7', '--pt-text': '#242338', '--pt-muted': '#9393a5',
    '--pt-background': '#f6f7fb', '--pt-panel': '#fff', '--pt-panel-raised': '#fafbfe', '--pt-line': '#efeff5',
    '--club-accent-text': '#fff', '--purple': '#7955f6',
  }},
    React.createElement(MemberPinForm, {ar: lang === 'ar', mandatory: false, onChanged: () => {}})),
);
`;

async function changePinPhase() {
  const srv = await buildAndServe(changePinPage, 'change-pin-proof.tsx');
  try {
    for (const lang of ['ar', 'en']) {
      const tab = await browser.newPage();
      await tab.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true});
      const errors = [];
      tab.on('pageerror', (e) => errors.push(String(e)));
      await tab.goto(`${srv.url}?lang=${lang}`);
      await tab.waitForSelector('.pin-box');
      const tag = `[change PIN ${lang}]`;
      for (let i = 0; i < 3; i++) {
        await tab.click(`.pin-boxes:nth-of-type(${i + 1}) .pin-box`);
        await tab.keyboard.type('123456');
      }
      await tab.click('form button.primary');
      const alerted = await tab.waitForSelector('.pin-boxes [role=alert]', {timeout: 4000}).then(() => true).catch(() => false);
      check(`${tag} a wrong current PIN says why at the field`, alerted);
      const currentLeft = await tab.$$eval('.pin-boxes', (groups) => [...groups[0].querySelectorAll('.pin-box')].map((e) => e.value).join(''));
      check(`${tag} the current-PIN field is cleared`, currentLeft === '', currentLeft);
      const shake = await tab.$eval('.pin-boxes .pin-boxes-row', (e) => getComputedStyle(e).animationName).catch(() => '');
      check(`${tag} the current-PIN row shakes`, /pin-shake/.test(shake), shake);
      check(`${tag} no page errors`, errors.length === 0, errors.join('; '));
      await tab.screenshot({path: `/downloads/pin-change-${lang}-rejected.png`});
      await tab.close();
    }
  } finally {
    await srv.close();
  }
}

let ok = true;
const results = [];
const check = (name, pass, detail = '') => {
  results.push({name, pass, detail});
  if (!pass) ok = false;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const boxes = (page) => page.$$eval('.pin-box', (els) => els.map((e) => e.value));
const focusIndex = (page) =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll('.pin-box')];
    return all.indexOf(document.activeElement);
  });
const paste = (page, text) =>
  page.evaluate((t) => {
    const el = document.activeElement;
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    el.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
  }, text);

try {
  for (const lang of ['ar', 'en']) {
    const tab = await browser.newPage();
    await tab.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true});
    const errors = [];
    tab.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e).slice(0, 400)); });
    tab.on('console', (m) => console.log('CONSOLE', m.text().slice(0, 300)));
    await tab.goto(`${base}?lang=${lang}`);
    try {
      await tab.waitForSelector('.pin-box');
    } catch {
      console.log('BODY', (await tab.content()).slice(0, 600));
      throw new Error('component did not render');
    }
    const tag = `[${lang}]`;

    // 1. Six boxes, one per digit, numeric keyboard and no half-typed leftovers.
    const shape = await tab.$$eval('.pin-box', (els) =>
      els.map((e) => ({
        inputMode: e.getAttribute('inputmode'),
        pattern: e.getAttribute('pattern'),
        type: e.getAttribute('type'),
        maxLength: e.getAttribute('maxlength'),
        autoComplete: e.getAttribute('autocomplete'),
        label: e.getAttribute('aria-label'),
      })),
    );
    check(`${tag} six boxes, one digit each`, shape.length === 6, `got ${shape.length}`);
    check(
      `${tag} every box asks for a numeric keyboard`,
      shape.every((b) => b.inputMode === 'numeric' && b.pattern === '[0-9]*'),
      JSON.stringify(shape[0]),
    );
    check(
      `${tag} every box is labelled for a screen reader`,
      shape.every((b) => (b.label || '').length > 0),
      shape.map((b) => b.label).join(' | '),
    );
    check(
      `${tag} the password manager is offered the first box only`,
      shape[0].autoComplete === 'current-password' && shape.slice(1).every((b) => b.autoComplete === 'off' || b.autoComplete === 'one-time-code'),
      JSON.stringify(shape.map((b) => b.autoComplete)),
    );

    // 2. Typing advances box to box.
    await tab.click('.pin-box');
    await tab.keyboard.type('123456');
    check(`${tag} typing fills the boxes in order`, (await boxes(tab)).join('') === '123456', (await boxes(tab)).join(''));
    check(`${tag} focus ends in the last box`, (await focusIndex(tab)) === 5, String(await focusIndex(tab)));
    await tab.screenshot({path: `/downloads/pin-boxes-${lang}-filled.png`});
    check(`${tag} the form is told the complete code once`, (await tab.$eval('#value', (e) => e.textContent)) === '123456');
    check(`${tag} completion is reported once, with the whole code`, (await tab.$eval('#complete', (e) => e.textContent)) === '123456', await tab.$eval('#complete', (e) => e.textContent));

    // 3. A wrong code shakes, clears and says why.
    const rejectMsg = lang === 'ar' ? 'الرقم السري غير صحيح. جرّب تاني.' : 'That PIN is not right. Try again.';
    await tab.evaluate((m) => globalThis.__pin.reject(m), rejectMsg);
    const alerted = await tab
      .waitForSelector('[role=alert]', {timeout: 2000})
      .then(() => true)
      .catch(() => false);
    check(`${tag} a rejected code shows a readable message`, alerted);
    const afterReject = await boxes(tab);
    check(`${tag} a rejected code leaves no digits behind`, afterReject.join('') === '', afterReject.join(''));
    check(`${tag} a rejected code returns focus to the first box`, (await focusIndex(tab)) === 0, String(await focusIndex(tab)));
    const alertText = (await tab.$eval('[role=alert]', (e) => e.textContent.trim()).catch(() => '')) || '';
    check(`${tag} the message says the code was wrong`, /الرقم السري غير صحيح|not right/.test(alertText), alertText);
    const invalid = await tab.$$eval('.pin-box', (els) => els.every((e) => e.getAttribute('aria-invalid') === 'true')).catch(() => false);
    check(`${tag} the boxes are marked invalid for assistive tech`, invalid);
    const shake = await tab.$eval('.pin-boxes-row', (e) => getComputedStyle(e).animationName).catch(() => '');
    check(`${tag} the row shakes on rejection`, /pin-shake/.test(shake), shake);
    check(`${tag} the form is told the code is empty after rejection`, (await tab.$eval('#value', (e) => e.textContent)) === '');
    check(`${tag} the code is never reported complete after rejection`, (await tab.$eval('#complete', (e) => e.textContent)) === '');

    // 4. Paste of six digits from any box fills the row.
    await tab.click('.pin-box:nth-child(3)');
    await paste(tab, '987654');
    check(`${tag} a pasted six-digit code fills every box`, (await boxes(tab)).join('') === '987654', (await boxes(tab)).join(''));

    // 5. Paste tolerates spaces, dashes and Arabic-Indic digits.
    await tab.click('.pin-box');
    await paste(tab, lang === 'ar' ? '١٢ ٣٤-٥٦' : '12 34-56');
    check(`${tag} a pasted code with spaces and dashes still fills the row`, (await boxes(tab)).join('') === '123456', (await boxes(tab)).join(''));

    // 6. Backspace walks back.
    await tab.keyboard.press('Backspace');
    await tab.keyboard.press('Backspace');
    check(`${tag} backspace walks back through the boxes`, (await boxes(tab)).join('') === '1234', (await boxes(tab)).join(''));
    check(`${tag} backspace leaves focus on the box it emptied`, (await focusIndex(tab)) === 4, String(await focusIndex(tab)));

    // 7. A partial code is never reported as complete.
    await tab.click('.pin-box:nth-child(5)');
    await tab.keyboard.type('5');
    check(`${tag} a partial code stays partial`, (await boxes(tab)).join('') === '12345', (await boxes(tab)).join(''));
    check(`${tag} a partial code is never reported complete`, (await tab.$eval('#complete', (e) => e.textContent)) === '', await tab.$eval('#complete', (e) => e.textContent));

    // 8. Typing over a filled box replaces that digit and moves on.
    await tab.click('.pin-box:nth-child(3)');
    await tab.keyboard.type('9');
    check(`${tag} a digit typed over a filled box replaces it`, (await boxes(tab)).join('') === '12945', (await boxes(tab)).join(''));
    check(`${tag} and focus moves past the replaced box`, (await focusIndex(tab)) === 3, String(await focusIndex(tab)));

    // 9. Screen reader view of the component.
    const client = await tab.createCDPSession();
    const {nodes} = await client.send('Accessibility.getFullAXTree');
    const textboxes = nodes.filter((n) => n.role?.value === 'textbox' && n.name?.value);
    check(
      `${tag} the accessibility tree exposes six named boxes`,
      textboxes.length >= 6 && textboxes.every((n) => /Digit \d of 6|الخانة \d من 6/.test(n.name.value)),
      textboxes.map((n) => n.name.value).slice(0, 7).join(' | '),
    );
    const group = nodes.find((n) => n.role?.value === 'group' && /الرقم السري|PIN/.test(n.name?.value || ''));
    check(`${tag} the group of boxes has one accessible name`, Boolean(group), group?.name?.value || 'none');
    await client.detach();

    // 9. A phone-sized screenshot of the rejected state.
    await tab.evaluate(() => globalThis.__pin.clearError());
    await tab.evaluate((m) => globalThis.__pin.reject(m), rejectMsg);
    await tab.waitForSelector('[role=alert]', {timeout: 2000}).catch(() => {});
    await tab.screenshot({path: `/downloads/pin-boxes-${lang}-rejected.png`});
    check(`${tag} no page errors`, errors.length === 0, errors.join('; '));

    await tab.close();
  }
  await signInPhase();
  await changePinPhase();
} finally {
  await browser.close();
  server.close();
}

console.log(`\n${results.filter((r) => r.pass).length}/${results.length} checks passed`);
process.exit(ok ? 0 : 1);
