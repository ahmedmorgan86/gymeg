import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicLanguage} from '../app/lib/public-language.ts';

test('Server language follows English routes and the demo lang parameter only',()=>{
  assert.equal(publicLanguage('/',''),'ar');
  assert.equal(publicLanguage('/en/about',''),'en');
  assert.equal(publicLanguage('/en',''),'en');
  assert.equal(publicLanguage('/demo','?lang=en'),'en');
  assert.equal(publicLanguage('/demo','?lang=ar'),'ar');
  assert.equal(publicLanguage('/demo',''),'ar');
  assert.equal(publicLanguage('/sign-in','?lang=en'),'ar');
});

test('Client language preference keeps html lang/dir in sync',()=>{
  const source=readFileSync(new URL('../app/use-preference.ts',import.meta.url),'utf8');
  assert.match(source,/key!=='gymos\.language'/);
  assert.match(source,/document\.documentElement\.lang=value/);
  assert.match(source,/document\.documentElement\.dir=value==='ar'\?'rtl':'ltr'/);
});
