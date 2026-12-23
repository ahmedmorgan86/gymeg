import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const tsx=readFileSync(new URL('../app/public-chrome.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/public-chrome.module.css',import.meta.url),'utf8');
test('footer is compact premium, no slogan or floating volt trial',()=>{
  assert.doesNotMatch(tsx,/YOUR GYM\. ONE SYSTEM/);
  assert.match(tsx,/footerCta/);
  assert.match(tsx,/ابدأ 14 يوم مجانًا/);
  // The stylesheet is written one declaration per line, so these read the rule and its declarations
  // rather than one minified line. What is being guarded is the design: the recorded width, a
  // four-column footer, and a badge with no border of its own.
  assert.match(css,/\.footerTop\s*\{[^}]*max-width:\s*1180px/, 'the footer keeps the recorded 1180px');
  assert.match(css,/\.footerCols\s*\{[^}]*display:\s*grid[^}]*repeat\(\s*4/, 'four columns');
  assert.match(css,/\.footer :global\(\.site-badge\)\s*\{[^}]*border:\s*0/, 'the badge carries no border');
});
test('footer keeps links badge and rights',()=>{
  assert.match(tsx,/<SiteBadge \/>/);
  assert.match(tsx,/جميع الحقوق محفوظة/);
  assert.match(tsx,/wa\.me/);
  assert.match(tsx,/facebook\.com\/1456163137578933/);
});
