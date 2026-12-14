// Renders the WhatsApp panel with a made-up club so its opt-in states can be looked at
// at phone and desktop widths, in Arabic and English, without a database or a session.
//
// Needs @electric-sql/pglite, pglite-socket and playwright installed, and it boots
// `next dev` itself. Usage: node scripts/panel-fixture-shots.mjs [outDir]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { chromium } from 'playwright';
import { bootstrapDb } from '../tests/db-bootstrap-helpers.mjs';

const outDir = process.argv[2] || './panel-shots';
const PORT = Number(process.env.FIXTURE_PORT || 3016);
const DB = Number(process.env.FIXTURE_DB_PORT || 5438);
mkdirSync(outDir, { recursive: true });

const db = await bootstrapDb();
const server = new PGLiteSocketServer({ db, port: DB, host: '127.0.0.1' });
await server.start();
const next = spawn('npx', ['next', 'dev', '-p', String(PORT), '--webpack'], {
  env: { ...process.env, DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${DB}/postgres`, GYMOS_ALLOW_LOCAL_DB: '1', GYMOS_PANEL_FIXTURE: '1' },
  stdio: 'ignore',
  detached: true,
});

const url = `http://127.0.0.1:${PORT}/panel-fixture`;
let up = false;
for (let i = 0; i < 40; i++) {
  try { const r = await fetch(`${url}?lang=ar`); if (r.status === 200) { up = true; break; } } catch {}
  await new Promise((r) => setTimeout(r, 3000));
}
if (!up) { console.error('fixture route did not come up'); process.exit(1); }

const browser = await chromium.launch();
let missing = 0;
for (const [width, lang] of [[390, 'ar'], [1280, 'ar'], [390, 'en'], [1280, 'en']]) {
  const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
  await page.goto(`${url}?lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(2500);
  const heading = lang === 'ar' ? 'موافقات الأعضاء' : 'Member opt-in';
  const found = (await page.content()).includes(heading);
  if (!found) missing++;
  console.log(`${lang} ${width}: opt-in section ${found ? 'present' : 'MISSING'}`);
  await page.screenshot({ path: `${outDir}/panel-${width}-${lang}.png`, fullPage: true });
}
await browser.close();
try { process.kill(-next.pid, 'SIGKILL'); } catch { next.kill('SIGKILL'); }
await server.stop();
await db.close();
if (missing) { console.error(`${missing} shot(s) did not show the opt-in section`); process.exit(1); }
