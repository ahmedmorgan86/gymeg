import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import config from '../next.config.ts';

test('All routes receive baseline defense-in-depth security headers',async()=>{
 const rules=await config.headers();
 // The global rule now excludes the one path that is allowed to be framed by us, so it is found by
 // the header it carries rather than by a literal source of '/:path*'.
 const global=rules.find(rule=>rule.headers.some(h=>h.key==='X-Frame-Options'&&h.value==='DENY'));
 assert.ok(global,'global header rule is required');
 assert.notEqual(global.source,'/:path*','the global rule no longer matches every path blindly');
 const headers=Object.fromEntries(global.headers.map(h=>[h.key,h.value]));
 assert.equal(headers['X-Content-Type-Options'],'nosniff');
 assert.equal(headers['X-Frame-Options'],'DENY');
 assert.equal(headers['Referrer-Policy'],'strict-origin-when-cross-origin');
 assert.match(headers['Permissions-Policy'],/camera=\(self\)/);
 assert.match(headers['Strict-Transport-Security'],/max-age=/);
 const apk=rules.find(rule=>rule.source==='/downloads/:file*.apk');
 assert.ok(apk?.headers.some(h=>h.key==='Content-Disposition'));
});

test('Password recovery uses Firebase hosted action without an untrusted redirect',async()=>{
 const route=await readFile(new URL('../app/api/password/route.ts',import.meta.url),'utf8');
 const auth=await readFile(new URL('../app/lib/firebase-server-auth.ts',import.meta.url),'utf8');
 // The redirect target comes from the public site origin only, never from
 // the request body and never from an internal request host; the Firebase
 // provider ignores it and builds its own hosted action URL.
 assert.match(route,/resetPasswordForEmail\(body\.email\.trim\(\),new URL\('\/auth\/callback\/recovery',publicOrigin\(request\)\)\.href\)/);
 assert.doesNotMatch(route,/resetPasswordForEmail\([^)]*body\.(redirect|continueUrl|url)/);
 assert.match(auth,/requestType: 'PASSWORD_RESET', email/);
 assert.doesNotMatch(auth,/continueUrl:.*redirectTo/);
});
