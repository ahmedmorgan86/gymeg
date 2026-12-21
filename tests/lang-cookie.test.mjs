// A page's title and its body must speak the same language. The body's language is ?lang if the
// visitor gave one, else the stored choice; the server can read the cookie and cannot read
// localStorage, so the cookie is the mirror that lets generateMetadata agree with the body.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveLang,langCookie,LANG_COOKIE,isLang} from '../app/lib/lang-cookie.ts';

test('an explicit lang wins, then the cookie, then Arabic',()=>{
  assert.equal(resolveLang('en',undefined),'en','explicit English with no cookie');
  assert.equal(resolveLang('ar','en'),'ar','explicit Arabic beats a stored English');
  assert.equal(resolveLang(undefined,'en'),'en','stored English with no query');
  assert.equal(resolveLang(undefined,'ar'),'ar');
  assert.equal(resolveLang(undefined,undefined),'ar','no cookie and no query is Arabic');
  assert.equal(resolveLang('fr','en'),'en','a nonsense lang falls back to the stored choice');
  assert.equal(resolveLang(['en'],'ar'),'ar','an array parameter is not an explicit choice');
});

test('the cookie is first-party, a year at most, Lax, and not required',()=>{
  const cookie=langCookie('en');
  assert.match(cookie,new RegExp('^'+LANG_COOKIE+'=en'));
  assert.match(cookie,/Path=\//);
  assert.match(cookie,/SameSite=Lax/);
  assert.match(cookie,/Max-Age=31536000/,'one year, not longer');
  assert.match(cookie,/Secure/);
  assert.equal(isLang('en')&&isLang('ar'),true);
  assert.equal(isLang('fr'),false);
  assert.equal(isLang(undefined),false);
});

test('every page that sets its own metadata resolves the language the same way as its body',()=>{
  for(const file of ['app/sign-in/page.tsx','app/clubs/page.tsx','app/forgot-password/page.tsx','app/reset-password/page.tsx']){
    const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.match(source,/resolveLang\(query\.lang,\(await cookies\(\)\)\.get\(LANG_COOKIE\)\?\.value\)/,'%s reads the cookie as well as the query',file);
  }
  // The two pages that render a form pass the same resolution into the body, so the first paint
  // matches the title instead of correcting itself after hydration.
  for(const file of ['app/sign-in/page.tsx','app/clubs/page.tsx']){
    const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.match(source,/initialLang=resolveLang\(/,'%s hands the body the same language',file);
  }
});
