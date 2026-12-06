import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
test('platform trial and owner counters ignore deleted clubs',async()=>{
 const source=await read('app/lib/commercial.ts');
 const trials=source.match(/\(SELECT count\(\*\) FROM gymos\.trial_claims c[^;]*?AS trials,/);
 assert.ok(trials,'trials counter present');
 assert.match(trials[0],/JOIN gymos\.tenants/);
 assert.match(trials[0],/NOT LIKE '\[deleted\]%'/);
 const owners=source.match(/\(SELECT count\(DISTINCT m\.user_id\)[^;]*?AS owners,/);
 assert.ok(owners,'owners counter present');
 assert.match(owners[0],/JOIN gymos\.tenants/);
 assert.match(owners[0],/NOT LIKE '\[deleted\]%'/);
 assert.match(source,/\(SELECT count\(\*\) FROM gymos\.trial_claims\)::int AS trials_total/);
 assert.match(source,/trialsTotal:r\.trials_total/);
});
test('dashboard keeps the lifetime trial total as secondary text',async()=>{
 const source=await read('app/commercial-panel.tsx');
 assert.match(source,/\{st\.trials\}<\/b>\s*\{t\('تجارب بدأت','trials started'\)\}\{st\.trialsTotal>0&&<small/);
 assert.match(source,/من إجمالي '\+st\.trialsTotal\+' منذ البداية/);
});
