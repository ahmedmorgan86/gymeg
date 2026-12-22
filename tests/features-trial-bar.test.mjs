// Guards for the /features trial bar and the per-group trial line, checked against the source
// because the geometry needs a browser and the rules do not.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const css = readFileSync('app/features/features.module.css', 'utf8');
const bar = readFileSync('app/features/features-trial-bar.tsx', 'utf8');
const site = readFileSync('app/features/features-site.tsx', 'utf8');

test('the bar is hidden by default, so a page without JS looks as it does today', () => {
  assert.match(css, /\.trialBar\{display:none/, 'the bar is not hidden by default');
  assert.match(css, /\.trialBar\[data-visible="true"\]\{display:flex\}/, 'the visible rule is missing');
});

test('the bar never hides itself with the hidden attribute', () => {
  // Comments mention that the bar is hidden, so strip them before looking for the attribute.
  const code = bar.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /\bhidden\b/, 'the bar uses the hidden attribute instead of CSS');
});

test('both approved strings are present, verbatim', () => {
  assert.ok(bar.includes('14 يوم على ناديك، بلا كارت'), 'the Arabic sentence changed');
  assert.ok(bar.includes('14 days on your own club, no card'), 'the English sentence changed');
  assert.ok(bar.includes('ابدأ التجربة'), 'the Arabic button label changed');
  assert.ok(bar.includes('Start the trial'), 'the English button label changed');
});

test('the page has one trial destination', () => {
  assert.doesNotMatch(site, /\/demo/, 'a trial link on /features still opens /demo');
  const hrefs = [...site.matchAll(/href=\{trialHref\}/g)].length;
  assert.ok(hrefs >= 3, `expected the CTA, the bar and the group lines to share trialHref, saw ${hrefs}`);
});

test('three groups carry a button and four carry a plain link', () => {
  // The type declaration also names both values, so count the group entries only.
  const buttons = [...site.matchAll(/\{id:'[a-z]+',tryIt:'button'/g)].length;
  const links = [...site.matchAll(/\{id:'[a-z]+',tryIt:'link'/g)].length;
  assert.equal(buttons, 3, `expected three button groups, saw ${buttons}`);
  assert.equal(links, 4, `expected four link groups, saw ${links}`);
});

test('both forms of the group line exist and are marked for the observer', () => {
  assert.ok(site.includes('data-trial-line="button"'), 'the button line is not marked as one');
  assert.ok(site.includes('data-trial-line="link"'), 'the link line is not marked as one');
  assert.ok(site.includes('tryLineButton'), 'the button form is missing');
  assert.ok(site.includes('tryLineLink'), 'the link form is missing');
});

test('above 480 the bar yields only to a button line; below it, to any line', () => {
  assert.match(bar, /matchMedia\('\(min-width: 480px\)'\)/, 'the width the rule changes at is not declared');
  assert.match(bar, /!wide\.matches\|\|line\.getAttribute\('data-trial-line'\)==='button'/, 'the desktop rule is not the one agreed');
});
