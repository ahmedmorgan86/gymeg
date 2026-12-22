import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Ahmed, 2026-12-22: the Features page and the Pricing page each had a different header.
// Both must render the one shared header, marking only the current page differently.
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const features=read('app/features/features-site.tsx');
const pricing=read('app/pricing/pricing-site.tsx');
const header=read('app/public-site-header.tsx');
const css=read('app/public-site.module.css');

test('features and pricing render the same shared header',()=>{
  assert.match(features,/<PublicSiteHeader en=\{en\} current="features"/);
  assert.match(pricing,/<PublicSiteHeader en=\{en\} current="pricing"/);
  assert.doesNotMatch(features,/<header/);
  assert.doesNotMatch(pricing,/<header/);
});

test('the shared header is the only copy of the nav, tools and mobile menu',()=>{
  for(const label of ['المميزات','الباقات','التحميل','الشراء والدعم','تسجيل الدخول','أنديتي'])
    assert.ok(header.includes(label),label);
  assert.match(header,/PublicMobileNav/);
  assert.match(header,/data-testid="assistant-tool"/);
  assert.match(header,/aria-current=\{link\.page===current\?'page':undefined\}/);
});

test('the header carries its own band colours outside the .site scope',()=>{
  // Pricing's root is not .site, so the band variables must live on .header itself
  // or the same header paints uncoloured there.
  assert.match(css,/\.site,\.header\{--band:/);
});
