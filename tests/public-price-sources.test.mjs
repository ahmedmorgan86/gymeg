// Static public copy once advertised Standard at 800 and Pro at 1,400 long after the
// catalogue moved to 950 and 1,900: llms.txt typed its own numbers, and two AEO answers
// typed the old yearly figures. Every printed price now formats plan-catalogue.ts, and
// this guard fails if a hand-typed plan price creeps back into either surface.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planPriceText as P} from '../app/lib/plan-catalogue.ts';
import {aeoPages} from '../app/lib/aeo-pages.ts';
import {GET} from '../app/llms.txt/route.ts';

const catalogue = new Set([P.basic.m, P.basic.y, P.standard.m, P.standard.y, P.pro.m, P.pro.y]);

test('llms.txt prints the catalogue prices, not its own', async () => {
  const body = await GET().text();
  for (const [name, plan] of [['Basic', P.basic], ['Standard', P.standard], ['Pro', P.pro]]) {
    assert.ok(body.includes(`- ${name}: ${plan.m} EGP per month, or ${plan.y} EGP per year.`),
      `llms.txt carries the catalogue line for ${name}`);
  }
});

test('no AEO answer names a plan price outside the catalogue', () => {
  // A price figure is a number tied to a plan name or a currency on the same line.
  // Member/staff limits (150, 500, 10,000) are not prices and are left alone.
  const priceFigure = /(?:Basic|Standard|Pro)[^\n]{0,30}?(\d{1,3}(?:,\d{3})+|\d{3,4})\s*(?:EGP|ج\.م)|(\d{1,3}(?:,\d{3})+|\d{3,4})\s*(?:EGP|ج\.م)[^\n]{0,30}?(?:Basic|Standard|Pro)/g;
  for (const page of aeoPages) {
    for (const lang of ['ar', 'en']) {
      const text = JSON.stringify(page[lang]);
      for (const match of text.matchAll(priceFigure)) {
        const figure = match[1] ?? match[2];
        assert.ok(catalogue.has(figure),
          `${page.slug} (${lang}) prints ${figure} beside a plan name, which is not a catalogue price`);
      }
    }
  }
});

test('the two surfaces format the catalogue instead of typing figures', () => {
  const llms = readFileSync(new URL('../app/llms.txt/route.ts', import.meta.url), 'utf8');
  assert.match(llms, /from '\.\.\/lib\/plan-catalogue\.ts'/, 'llms.txt reads the catalogue');
  assert.doesNotMatch(llms, /- (Basic|Standard|Pro): \d/, 'no plan line starts with a typed figure');
  const aeo = readFileSync(new URL('../app/lib/aeo-pages.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(aeo, /(?:8,000|14,000)[^\n]{0,20}(?:Standard|Pro)|(?:Standard|Pro)[^\n]{0,20}(?:8,000|14,000)/,
    'the retired yearly figures do not return beside a plan name');
});
