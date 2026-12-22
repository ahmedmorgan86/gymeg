import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const robots = readFileSync(new URL('../app/robots.ts', import.meta.url), 'utf8');
const llms = readFileSync(new URL('../app/llms.txt/route.ts', import.meta.url), 'utf8');

test('robots.txt names the assistant crawlers instead of leaving them to the wildcard', () => {
  for (const agent of ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'Bingbot']) {
    assert.match(robots, new RegExp(`'${agent}'`), `${agent} is named`);
  }
  // Named agents get the same rules as everyone else: the public pages open, the app routes shut.
  assert.match(robots, /\.\.\.assistantAgents\.map\(userAgent=>\(\{userAgent,allow:'\/',disallow:closed\}\)\)/, 'named agents share the public allow list');
  assert.match(robots, /const closed=\[/, 'one list of closed routes');
  for (const path of ['/api/', '/member', '/clubs', '/support-login']) {
    assert.ok(robots.includes(`'${path}'`), `${path} stays closed`);
  }
  // A preview deploy must stay unreadable, as it was before.
  assert.match(robots, /if\(!indexingAllowed\(\)\)return \{rules:\{userAgent:'\*',disallow:'\/'\}\}/, 'preview stays closed');
});

test('llms.txt states only facts the public pages state', () => {
  assert.match(llms, /14-day free trial/, 'the trial is described');
  assert.match(llms, /No card is needed/, 'the trial needs no card');
  assert.match(llms, /InstaPay transfer or by wallet/, 'the payment route is the real one');
  // Prices are formatted from plan-catalogue.ts, never typed here: typed figures are
  // how this file kept advertising 800/1,400 after the catalogue moved on. The rendered
  // amounts themselves are guarded in public-price-sources.test.mjs.
  assert.match(llms, /planPriceText/, 'prices come from the catalogue');
  for (const slot of ['${P.basic.m} EGP per month', '${P.standard.m} EGP per month', '${P.pro.m} EGP per month',
                      '${P.basic.y} EGP per year', '${P.standard.y} EGP per year', '${P.pro.y} EGP per year']) {
    assert.ok(llms.includes(slot), `${slot} is stated`);
  }
  // The claims the landing page must never make.
  for (const banned of ['best', 'cheapest', 'number one', '#1', 'trusted by', 'customers', 'Excel', 'spreadsheet import']) {
    assert.ok(!llms.toLowerCase().includes(banned.toLowerCase()), `no claim about "${banned}"`);
  }
  assert.match(llms, /noindex/, 'the file itself is not a search result');
  assert.match(llms, /indexingAllowed\(\)/, 'a preview deploy serves nothing');
});

// A public page without a <main> landmark gives a screen reader no way past the
// header, and every AEO page (/faq, /downloads, /demo, and their /en twins) is
// rendered by AeoPageView. Measured on the live site 22 Dec 14:00: /faq,
// /faq?lang=en and /en/faq all answered 200 with zero <main> elements.
test('the AEO page view gives every public page a main landmark', () => {
  const view = readFileSync(new URL('../app/aeo-page.tsx', import.meta.url), 'utf8');
  assert.match(view, /<main>\s*<article className=\{styles\.page\}>/, 'content sits inside <main>');
  assert.match(view, /<\/article>\s*<\/main>/, '<main> closes after the content');
});
