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

test('Server language follows the lang parameter on pages whose HTML is rendered in English',()=>{
  for(const path of ['/guides/windows','/guides/manager','/guides/employees','/guides/members','/member-install','/management-install','/windows-install']){
    assert.equal(publicLanguage(path,'?lang=en'),'en',path);
    assert.equal(publicLanguage(path,''),'ar',path);
  }
  assert.equal(publicLanguage('/guides/windows','?lang=ar'),'ar');
});

test('The English public site never links to a guide without the English parameter',()=>{
  for(const file of ['../app/public-site.tsx','../app/mobile-install-guide.tsx','../app/windows-install/page.tsx']){
    const source=readFileSync(new URL(file,import.meta.url),'utf8');
    assert.doesNotMatch(source,/href="\/guides\//,file);
  }
});

test('English legal links open the English page instead of a redirect through the Arabic one',()=>{
  for(const file of ['../app/public-site.tsx','../app/guides/guide-view.tsx','../app/mobile-install-guide.tsx','../app/windows-install/page.tsx']){
    const source=readFileSync(new URL(file,import.meta.url),'utf8');
    assert.doesNotMatch(source,/'\/(terms|privacy)'\s*\+[^}]*lang=en/,file);
  }
});

test('A guessed /compare or /guides address lands on a real page instead of a 404',()=>{
  const config=readFileSync(new URL('../next.config.ts',import.meta.url),'utf8');
  for(const [source,destination] of [['/compare','/features'],['/en/compare','/en/features'],['/guides','/#downloads'],['/en/guides','/en/about#downloads']]){
    assert.ok(config.includes(`source:'${source}',destination:'${destination}'`),`${source} -> ${destination}`);
  }
});

test('Client language preference keeps html lang/dir in sync',()=>{
  const source=readFileSync(new URL('../app/use-preference.ts',import.meta.url),'utf8');
  assert.match(source,/key!=='gymos\.language'/);
  assert.match(source,/document\.documentElement\.lang=value/);
  assert.match(source,/document\.documentElement\.dir=value==='ar'\?'rtl':'ltr'/);
});
