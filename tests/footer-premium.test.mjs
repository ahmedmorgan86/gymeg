import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const tsx=readFileSync(new URL('../app/public-chrome.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/public-chrome.module.css',import.meta.url),'utf8');
test('footer is compact premium, no slogan or floating volt trial',()=>{
  assert.doesNotMatch(tsx,/YOUR GYM\. ONE SYSTEM/);
  assert.match(tsx,/footerCta/);
  assert.match(tsx,/ابدأ 30 يوم مجانًا/);
  assert.match(css,/\.footerTop\{max-width:1180px/);
  assert.match(css,/\.footerCols\{display:grid;grid-template-columns:repeat\(4/);
  assert.match(css,/\.footer :global\(\.site-badge\)\{[^}]*border:0/);
});
test('footer keeps links badge and rights',()=>{
  assert.match(tsx,/<SiteBadge \/>/);
  assert.match(tsx,/جميع الحقوق محفوظة/);
  assert.match(tsx,/wa\.me/);
  assert.match(tsx,/facebook\.com\/1456163137578933/);
});
