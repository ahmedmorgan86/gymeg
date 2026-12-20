import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pages=['app/copyright.tsx','app/public-site.tsx','app/features/features-site.tsx','app/pricing/pricing-site.tsx'];

test('the public credit line names the product, never the owner',()=>{
  for(const page of pages){
    assert.ok(!read(page).includes('Ahmed Morgan'),`${page} still credits the owner by name`);
  }
});

test('the public credit line carries the decided wording in both languages',()=>{
  for(const page of pages){
    const source=read(page);
    // Pages render the one unified PublicFooter; the credit line lives there.
    const footer=source.includes('PublicFooter')?read('app/public-chrome.tsx'):source;
    assert.ok(footer.includes('GymEG'),`${page} lost the GymEG credit`);
    assert.ok(footer.includes('جميع الحقوق محفوظة'),`${page} lost the Arabic rights line`);
    assert.ok(footer.includes('All rights reserved.'),`${page} lost the English rights line`);
  }
});

test('the credit year comes from the clock, not from a constant',()=>{
  for(const page of pages){
    assert.ok(!/© 20\d\d/.test(read(page)),`${page} hard-codes the credit year`);
  }
});
