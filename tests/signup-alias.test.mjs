import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';

// /signup answered 404 on the live site (measured 22 December 2026: 12,263 bytes of not-found for a visitor
// looking for «إنشاء حساب»), while the real screen is /sign-in?register=1. The alias has to be a permanent
// redirect in both languages, and it has to point at the register screen rather than the plain sign-in form.
const config=readFileSync(new URL('../next.config.ts',import.meta.url),'utf8');
const rule=(source)=>{const at=config.indexOf(`{source:'${source}'`);assert.ok(at>0,`no redirect rule for ${source}`);const end=config.indexOf('}',at);return config.slice(at,end+1);};

test('/signup redirects permanently to the register screen',()=>{
  const r=rule('/signup');
  assert.match(r,/destination:'\/sign-in\?register=1'/);
  assert.match(r,/permanent:true/,'a 308, not a temporary hop');
});

test('/en/signup redirects permanently and keeps the language',()=>{
  const r=rule('/en/signup');
  assert.match(r,/destination:'\/sign-in\?register=1&lang=en'/);
  assert.match(r,/permanent:true/);
});

test('the older /sign-up alias still points at the same screen',()=>{
  const r=rule('/sign-up');
  assert.match(r,/destination:'\/sign-in\?register=1'/);
});
