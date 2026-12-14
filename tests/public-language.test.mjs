import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicLanguage} from '../app/lib/public-language.ts';
import {langCookie,LANG_COOKIE} from '../app/lib/lang-cookie.ts';

test('Server language follows English routes and the demo lang parameter only',()=>{
  assert.equal(publicLanguage('/',''),'ar');
  assert.equal(publicLanguage('/en/about',''),'en');
  assert.equal(publicLanguage('/en',''),'en');
  assert.equal(publicLanguage('/demo','?lang=en'),'en');
  assert.equal(publicLanguage('/demo','?lang=ar'),'ar');
  assert.equal(publicLanguage('/demo',''),'ar');
  // An explicit lang parameter wins on every surface, including the ones that
  // used to correct themselves after hydration.
  assert.equal(publicLanguage('/sign-in','?lang=en'),'en');
});

test('The document language follows the account language cookie before first paint',()=>{
  assert.equal(publicLanguage('/sign-in','','en'),'en');
  assert.equal(publicLanguage('/member','','en'),'en');
  assert.equal(publicLanguage('/member/guide','','en'),'en');
  assert.equal(publicLanguage('/clubs','','ar'),'ar');
  assert.equal(publicLanguage('/sign-in','','ar'),'ar');
  assert.equal(publicLanguage('/sign-in','','nonsense'),'ar');
  assert.equal(publicLanguage('/sign-in','',''),'ar');
  assert.equal(publicLanguage('/sign-in','',null),'ar');
  // The public marketing pages keep the language of their own route, whatever the account prefers.
  assert.equal(publicLanguage('/','','en'),'ar');
  assert.equal(publicLanguage('/pricing','','en'),'ar');
  assert.equal(publicLanguage('/en/about','','ar'),'en');
  // The club workspace is the home route with ?workspace=1 and does follow the account.
  assert.equal(publicLanguage('/','?workspace=1','en'),'en');
  // The route decides English first, then the explicit parameter, then the cookie.
  assert.equal(publicLanguage('/en/about','','ar'),'en');
  assert.equal(publicLanguage('/en/about','?lang=ar','ar'),'en');
  assert.equal(publicLanguage('/pricing','?lang=en','ar'),'en');
});

test('The language preference is mirrored into a first-party cookie the server can read',()=>{
  assert.match(langCookie('en'),/^gymos_lang=en; Path=\/; Max-Age=\d+; SameSite=Lax; Secure$/);
  assert.match(langCookie('ar'),/^gymos_lang=ar;/);
  assert.equal(LANG_COOKIE,'gymos_lang');
  const source=readFileSync(new URL('../app/use-preference.ts',import.meta.url),'utf8');
  assert.match(source,/document\.cookie=langCookie\(value\)/);
  const proxy=readFileSync(new URL('../proxy.ts',import.meta.url),'utf8');
  assert.match(proxy,/publicLanguage\([^)]*LANG_COOKIE[^)]*\)/);
});

test('Guide pages declare a canonical address and their language pair',()=>{
  for(const file of ['../app/guides/[slug]/page.tsx','../app/member/guide/page.tsx']){
    const source=readFileSync(new URL(file,import.meta.url),'utf8');
    assert.match(source,/alternates:\{canonical:/,file);
    assert.match(source,/languages:\{ar:/,file);
  }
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

test('The public guides are indexable and listed in the sitemap; the owner and support guides are not',async()=>{
  const {publicGuideSlugs}=await import('../app/lib/guide-visibility.ts');
  assert.deepEqual([...publicGuideSlugs].sort(),['employees','manager','members','windows']);
  const {default:sitemap}=await import('../app/sitemap.ts');
  const urls=sitemap().map((entry)=>entry.url);
  for(const slug of ['manager','members','employees','windows']){
    assert.ok(urls.includes('https://gymeg.com/guides/'+slug),'ar guide '+slug);
    assert.ok(urls.includes('https://gymeg.com/guides/'+slug+'?lang=en'),'en guide '+slug);
  }
  assert.ok(!urls.some((url)=>url.includes('/guides/platform-owner')),'owner guide stays out');
  assert.ok(!urls.some((url)=>url.includes('/guides/support')),'support guide stays out');
  assert.ok(!urls.some((url)=>url.includes('/member/guide')),'member guide stays out');
  const page=readFileSync(new URL('../app/guides/[slug]/page.tsx',import.meta.url),'utf8');
  assert.match(page,/index:publicGuideSlugs\.includes\(slug\)&&indexingAllowed\(\)/);
});
