import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
const dir='supabase/migrations';
const files=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
const read=f=>readFileSync(dir+'/'+f,'utf8');
const code=sql=>sql.replace(/--[^\n]*/g,'');

test('no migration after the scheduler install points a worker at a retired host',()=>{
 const later=files.filter(f=>f>'20261022213838_messaging_vault_scheduler.sql');
 assert.ok(later.length>0);
 for(const f of later)assert.doesNotMatch(code(read(f)),/vercel\.app/,f+' must not reference a retired host');
});

test('the worker URL migration moves the job to gymeg.com through the shared helper',()=>{
 const sql=read('20261203000000_whatsapp_cron_url_gymeg.sql');
 assert.match(sql,/https:\/\/gymeg\.com/);
 assert.match(sql,/gymos_whatsapp_cron_url/);
 assert.match(sql,/gymos\.cron_install_disabled\('gymos-whatsapp-worker'/);
 assert.doesNotMatch(sql,/active\s*=>\s*true/i);
});

test('the worker URL migration never reads the cron catalog directly',()=>{
 for(const f of files)assert.doesNotMatch(code(read(f)),/FROM\s+cron\.job|UPDATE\s+cron\.job/i,f+' must not read cron.job directly');
});

test('the job command keeps the stored worker URL ahead of any built-in default',()=>{
 const sql=read('20261022213838_messaging_vault_scheduler.sql');
 const order=[sql.indexOf("name='gymos_whatsapp_cron_url'"),sql.indexOf("current_setting('app.whatsapp_cron_url'"),sql.indexOf("'https://gymos-enterprise.vercel.app'")];
 assert.ok(order.every(i=>i>0));
 assert.deepEqual([...order].sort((a,b)=>a-b),order);
});
