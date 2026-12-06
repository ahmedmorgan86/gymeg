import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const forms=['app/sign-in/login.tsx','app/member/member-app.tsx','app/member/member-pin-form.tsx','app/password-form.tsx','app/auth/action/handler.tsx','app/sms-settings-card.tsx'];
for(const path of forms)test(path+' uses POST for native form fallback',async()=>{
 const source=await readFile(new URL('../'+path,import.meta.url),'utf8');
 const tags=source.match(/<form\b[^>]*>/g)||[];
 assert.ok(tags.length>0);
 for(const tag of tags)assert.match(tag,/\bmethod="post"/);
});
