import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

// Every server component that asks who is signed in must tell an outage apart from "signed out".
// A page that lets ServiceUnavailable throw answers with a 500; a page that catches it and
// redirects to /sign-in tells a signed-in person they are signed out.
const PAGES=['app/page.tsx','app/sign-in/page.tsx','app/platform/page.tsx','app/guides/[slug]/page.tsx','app/guides/devices/page.tsx','app/support-install/page.tsx'];

function walk(dir,out=[]){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    const p=join(dir,entry.name);
    if(entry.isDirectory())walk(p,out);
    else if(entry.name==='page.tsx'||entry.name==='layout.tsx')out.push(p);
  }
  return out;
}

test('no server component calls getChatGPTUser directly', () => {
  const offenders=walk(new URL('../app',import.meta.url).pathname)
    .filter((p)=>/\bgetChatGPTUser\s*\(/.test(readFileSync(p,'utf8')));
  assert.deepEqual(offenders,[],'pages must use authState(), which separates an outage from signed-out');
});

test('each page that asks for identity handles the outage state', () => {
  for(const p of PAGES){
    const source=read(p);
    assert.match(source,/authState/,p+' must ask authState()');
    assert.doesNotMatch(source,/getChatGPTUser/,p+' must not call getChatGPTUser directly');
    if(p!=='app/sign-in/page.tsx') assert.match(source,/ServiceDown/,'page must render the outage screen: '+p);
  }
});

test('authState separates an outage from a signed-out visitor and rethrows anything else', () => {
  const source=read('app/chatgpt-auth.ts');
  assert.match(source,/export async function authState\(\):Promise<\{user:ChatGPTUser\|null;outage:boolean\}>/);
  assert.match(source,/catch\(error\)\{if\(isServiceUnavailable\(error\)\)return\{user:null,outage:true\};throw error;\}/);
});

test('the outage screen says what is true, in both languages, with one action', () => {
  const source=read('app/service-down.tsx');
  assert.match(source,/الخدمة مش متاحة/);
  assert.match(source,/Service unavailable/);
  assert.match(source,/مفيش حاجة اتغيرت/);
  assert.match(source,/Nothing was changed/);
  assert.equal((source.match(/<Link/g)??[]).length,1,'exactly one action');
  assert.doesNotMatch(source,/href=[^\n]{0,60}sign-in/,'an outage is not a sign-out: never link to sign-in');
});
