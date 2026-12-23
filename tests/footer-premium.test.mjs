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
  // 1200, from the design kit: it sets one container at 1200 and draws the header bar and the footer
  // panel at the same width, edge to edge. The older 1180 record is superseded - a footer 20px inside
  // the header is the one thing the board does not show.
  assert.match(css,/\.footerTop\s*\{[^}]*max-width:\s*1200px/, 'the footer shares the kit container width');
  assert.match(css,/\.header\s*\{[^}]*max-width:\s*1200px/, 'and so does the header above it');
  assert.match(css,/\.footerCols\s*\{[^}]*display:\s*grid[^}]*repeat\(\s*4/, 'four columns');
  assert.match(css,/\.footer :global\(\.site-badge\)\s*\{[^}]*border:\s*0/, 'the badge carries no border');
});
test('footer keeps links badge and rights',()=>{
  assert.match(tsx,/<SiteBadge \/>/);
  assert.match(tsx,/جميع الحقوق محفوظة/);
  assert.match(tsx,/wa\.me/);
  assert.match(tsx,/facebook\.com\/1456163137578933/);
});
