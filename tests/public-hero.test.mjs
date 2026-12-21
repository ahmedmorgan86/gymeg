import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const site = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
const pricing = readFileSync(new URL('../app/pricing/pricing-site.tsx', import.meta.url), 'utf8');
const englishHome = readFileSync(new URL('../app/en/page.tsx', import.meta.url), 'utf8');

test('the hero note is one short price line, not the whole plan table', () => {
  // The owner moved this line from a <small> under the buttons to a paragraph directly under
  // the h1, in his own words, on 15 Dec. The contract is the same: one short line naming the
  // starting price, not the plan table.
  // Updated 2026-12-17: the line now goes through keepUnits(), so a price can never be split from its
  // currency across a line break. The wrapper is allowed here; the contract is unchanged.
  // The line is written once, as heroPriceLine, and the hero renders that constant through
  // keepUnits. The guard reads the constant rather than matching the JSX around it, so the
  // wording can change without breaking a test about the contract.
  const note = site.match(/const heroPriceLine=t\(`([^`]+)`,`([^`]+)`\)/);
  assert.ok(note, 'the hero price line is written once, as heroPriceLine');
  assert.match(site, /<p className=\{styles\.priceLine\}[^>]*>\{keepUnits\(heroPriceLine\)\}<\/p>/, 'the hero renders the price line through keepUnits');
  const [ar, en] = [note[1], note[2]];
  assert.match(ar, /\$\{P\.basic\.m\}/, 'the Arabic line names the catalogue starting price');
  assert.match(en, /\$\{P\.basic\.m\}/, 'the English line names the catalogue starting price');
  assert.doesNotMatch(ar, /Standard|Pro/, 'the plan split is not repeated in the hero');
  assert.doesNotMatch(en, /Standard|Pro/, 'the plan split is not repeated in the hero');
  assert.ok(ar.length < 90 && en.length < 90, 'the line stays short enough to read on a phone');
});

test('the hero buttons do not pretend to leave the site', () => {
  // The hero carries one primary and one secondary action; the features link lives in
  // the navigation and the footer instead of competing as a third button.
  for (const label of ['ابدأ تجربة 30 يومًا', 'شوف النظام قبل التسجيل']) {
    const at = site.indexOf(`{t('${label}'`);
    assert.ok(at > 0, `${label} is rendered`);
    // The button's own children end at the next closing tag; the arrow used to sit there.
    const children = site.slice(at, at + 260);
    assert.doesNotMatch(children, /<ArrowUpRight/, `${label} carries no outbound arrow`);
  }
});

test('the billing switch offers two choices and the discount sits outside it', () => {
  const group = /role="group" aria-label=\{t\('طريقة الدفع'[\s\S]*?<\/div>/.exec(pricing)?.[0] ?? '';
  assert.equal((group.match(/<button/g) ?? []).length, 2, 'exactly two options');
  assert.doesNotMatch(group, /هدية|free/, 'no badge inside the switch');
  assert.match(pricing, /styles\.discountNote/, 'the discount is its own note');
});

test('/en opens the English home instead of redirecting to the about page', () => {
  assert.doesNotMatch(englishHome, /redirect\(/, 'no redirect');
  assert.match(englishHome, /<PublicSite en plans=\{await publishedPlans\(\)\} \/>/, 'it renders the English site');
});
