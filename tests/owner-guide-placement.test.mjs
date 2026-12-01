import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../app/'+f,import.meta.url),'utf8');
test('platform owner guide is not linked from the public site and is shown in the platform owner page',()=>{
 assert.ok(!read('public-site.tsx').includes('Platform_Owner')&&!read('public-site.tsx').includes('platform-owner'));
 const panel=read('commercial-panel.tsx');
 assert.ok(/\{platform&&<section[^\n]*\/guides\/platform-owner/.test(panel));
});
