import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

// A worker only replaces itself when the browser fetches the script again. Served as a plain static
// file it went out `public, max-age=31536000, immutable` (measured on 2b3802a3), so the periodic
// update check was answered from the HTTP cache and a browser could keep an old worker for a year -
// the deploy that fixed the worker itself never reached it. Two things have to hold: the response
// must be revalidated, and the registration must tell the browser to skip the HTTP cache for the
// script. Either one alone leaves a path where the old worker survives a deploy.
test('both worker scripts are revalidated instead of cached for a year',()=>{
  const config=read('next.config.ts');
  for(const path of ['/sw.js','/member-sw.js']){
    const rule=new RegExp("\\{source:'"+path.replace(/[.\/]/g,'\\$&')+"',headers:\\[\\{key:'Cache-Control',value:'no-cache[^']*'\\}\\]\\}");
    assert.match(config,rule,`${path} must answer no-cache, not the static immutable header`);
  }
});

test('every registration asks the browser to bypass the HTTP cache for the worker script',()=>{
  for(const file of ['app/lib/platform-alerts.ts','app/use-offline.ts','app/member/member-app.tsx']){
    const text=read(file);
    const calls=[...text.matchAll(/serviceWorker\.register\((?:[^()]|\([^()]*\))*\)/g)].map(match=>match[0]);
    assert.ok(calls.length>0,`${file} must register a worker`);
    for(const call of calls)assert.match(call,/updateViaCache:'none'/,`${file}: ${call.slice(0,70)} must pass updateViaCache:'none'`);
  }
});
