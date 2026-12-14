// Proof for the in-app assistant: one screenshot and one answer per console screen.
//
//   node tests/assistant-proof/run.mjs
//
// It bundles the REAL assistant panel and answers /api/assistant with the same module
// the route answers through (app/lib/assistant-reply.ts) with no model available — the
// state a capped or busy free tier leaves the member in. For every section it opens the
// panel on that screen, taps the screen's own opening question, waits for the answer and
// writes the answer text plus a PNG to /downloads/assistant-proof/.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {GUIDE_SECTIONS} from '../../app/lib/assistant-guide.ts';
import {suggestionsFor} from '../../app/lib/assistant-suggestions.ts';
import {guideAnswer} from '../../app/lib/assistant-fallback.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const harnessRequire = createRequire(path.join(root, 'tests/harness/package.json'));
const {build} = harnessRequire('esbuild');
const {chromium} = harnessRequire('playwright-core');

const outDir = '/downloads/assistant-proof';
mkdirSync(outDir, {recursive: true});

const result = await build({
  entryPoints: [path.join(here, 'entry.tsx')],
  absWorkingDir: root,
  bundle: true,
  write: false,
  outdir: '/tmp/gymeg-assistant-proof',
  format: 'iife',
  target: 'chrome120',
  jsx: 'transform',
  // React comes from the page itself (UMD), so the proof needs no app install.
  alias: {
    react: '/workspace/proofshim/react-shim.js',
    'react-dom': '/workspace/proofshim/react-dom-shim.js',
    'react-dom/client': '/workspace/proofshim/react-dom-client-shim.js',
    'react/jsx-runtime': '/workspace/proofshim/jsx-runtime-shim.js',
    'react/jsx-dev-runtime': '/workspace/proofshim/jsx-runtime-shim.js',
  },
  inject: ['/workspace/proofshim/jsx-global.js'],
  minify: false,
  loader: {'.tsx': 'tsx', '.ts': 'ts', '.css': 'local-css', '.svg': 'dataurl', '.png': 'dataurl', '.json': 'json'},
  define: {'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_GYMOS_ASSISTANT': '"1"'},
  logLevel: 'error',
});
const pick = (ext) => result.outputFiles.filter((f) => f.path.endsWith(ext)).map((f) => f.text).join('\n');
const sheets = ['app/globals.css', 'app/gymeg-design.css'].map((f) => readFileSync(path.join(root, f), 'utf8')).join('\n');
const js = pick('.js');
const css = sheets + '\n' + pick('.css');

// One page, one bundle, the repo's own fonts: same server shape the harness uses.
const http = await import('node:http');
const publicDir = path.join(root, 'public');
const html = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>@font-face{font-family:Cairo;src:url('/fonts/cairo-0.ttf') format('truetype');font-weight:400}</style><style>${css}</style>
<script>window.process={env:{}};</script>
<script src="/umd/react.js"></script><script src="/umd/react-dom.js"></script><body><div id="r"></div><script src="/app.js"></script></body></html>`;
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url.startsWith('/umd/')) {
    res.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'});
    return res.end(readFileSync(path.join('/workspace/proofshim', path.basename(url))));
  }
  if (url === '/app.js') { res.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'}); return res.end(js); }
  if (url !== '/') {
    const file = path.join(publicDir, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
    try { return res.writeHead(200).end(readFileSync(file)); } catch { res.writeHead(404); return res.end('not found'); }
  }
  res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
  res.end(html);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const records = [];
const failures = [];

for (const lang of ['ar', 'en']) {
  const ar = lang === 'ar';
  const context = await browser.newContext({viewport: {width: 390, height: 844}, locale: ar ? 'ar-EG' : 'en-GB', reducedMotion: 'reduce'});
  const page = await context.newPage();
  for (const [index, section] of GUIDE_SECTIONS.entries()) {
    const chips = suggestionsFor(section.id, ar, {canManage: true, isAdmin: true});
    const question = chips.find((q) => (guideAnswer(q, lang, section.id).section ?? section.id) === section.id) ?? chips[0];
    const expected = guideAnswer(question, lang, section.id);
    try {
      await page.goto(`${base}?lang=${lang}&section=${section.id}`);
      await page.waitForSelector('button[aria-label]', {timeout: 15000});
      await page.getByRole('button', {name: ar ? 'افتح مساعد GymEG' : 'Open the GymEG assistant'}).click();
      await page.getByRole('button', {name: question, exact: true}).click();
      const firstLine = expected.reply.split('\n')[0].slice(0, 40);
      await page.waitForFunction((text) => document.body.innerText.includes(text), firstLine, {timeout: 15000});
      await page.waitForTimeout(150);
      const panel = await page.evaluate(() => {
        const node = [...document.querySelectorAll('section')].find((s) => /مساعد GymEG|GymEG assistant/.test(s.getAttribute('aria-label') || ''));
        return node ? node.innerText.replace(/\n+/g, ' | ') : '';
      });
      const file = path.join(outDir, `${lang}-${String(index + 1).padStart(2, '0')}-${section.id}.png`);
      await page.screenshot({path: file});
      records.push({lang, section: section.id, screen: ar ? section.ar : section.en, question, answer: expected.reply, panel, file});
      console.log(`ok   ${lang} ${section.id.padEnd(14)} ${question}`);
    } catch (error) {
      failures.push({lang, section: section.id, question, error: String(error).split('\n')[0]});
      console.log(`FAIL ${lang} ${section.id.padEnd(14)} ${String(error).split('\n')[0]}`);
    }
  }
  await context.close();
}

// One deliberate move: a question that names another screen must land there.
const navContext = await browser.newContext({viewport: {width: 390, height: 844}, locale: 'ar-EG', reducedMotion: 'reduce'});
const navPage = await navContext.newPage();
await navPage.goto(`${base}?lang=ar&section=overview`);
await navPage.getByRole('button', {name: 'افتح مساعد GymEG'}).click();
await navPage.getByPlaceholder('اكتب سؤالك…').fill('عايز أشوف المتواجدين دلوقتي في النادي');
await navPage.getByPlaceholder('اكتب سؤالك…').press('Enter');
await navPage.waitForTimeout(2600);
const navigation = await navPage.evaluate(() => ({
  navigated: window.__navigated ?? null,
  panelOpen: [...document.querySelectorAll('section')].some((s) => /مساعد GymEG/.test(s.getAttribute('aria-label') || '')),
}));
await navPage.screenshot({path: path.join(outDir, 'nav-attendance.png')});
await navContext.close();

await browser.close();
await new Promise((r) => server.close(r));

writeFileSync(path.join(outDir, 'results.json'), JSON.stringify({records, failures, navigation}, null, 2));
console.log(`\n${records.length} screens answered, ${failures.length} failed; navigation: ${JSON.stringify(navigation)}`);
if (failures.length) process.exitCode = 1;
