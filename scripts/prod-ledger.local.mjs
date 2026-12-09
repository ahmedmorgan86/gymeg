import {readFileSync,readdirSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
let user=readFileSync(V+'username','utf8').trim();
if(!user.includes('.')) user=user+'.aynycpumwcopbnkbkqhr';
const pass=readFileSync(V+'password','utf8').trim();
const dir='/tmp/g4/supabase/migrations/';
const files=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
const RE={
  table:/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:gymos\.)?"?([a-z0-9_]+)"?/gi,
  func:/create\s+(?:or\s+replace\s+)?function\s+(?:gymos\.)?"?([a-z0-9_]+)"?\s*\(/gi,
  policy:/create\s+policy\s+"?([a-z0-9_]+)"?\s+on\s+(?:gymos\.)?"?([a-z0-9_]+)"?/gi,
  trigger:/create\s+trigger\s+"?([a-z0-9_]+)"?/gi,
  index:/create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(?:gymos\.)?"?([a-z0-9_]+)"?/gi,
};
function expected(sql){
  const out={tables:new Set(),funcs:new Set(),policies:new Set(),triggers:new Set(),indexes:new Set()};
  for(const m of sql.matchAll(RE.table))out.tables.add(m[1].toLowerCase());
  for(const m of sql.matchAll(RE.func))out.funcs.add(m[1].toLowerCase());
  for(const m of sql.matchAll(RE.policy))out.policies.add(m[1].toLowerCase()+'@'+m[2].toLowerCase());
  for(const m of sql.matchAll(RE.trigger))out.triggers.add(m[1].toLowerCase());
  for(const m of sql.matchAll(RE.index))out.indexes.add(m[1].toLowerCase());
  return out;
}
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user,password:pass,ssl:{rejectUnauthorized:false},statement_timeout:60000});
await c.connect();
const t=(await c.query("select table_name from information_schema.tables where table_schema='gymos'")).rows.map(r=>r.table_name.toLowerCase());
const f=(await c.query("select distinct p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='gymos'")).rows.map(r=>r.proname.toLowerCase());
const pol=(await c.query("select p.polname,c.relname from pg_policy p join pg_class c2 on c2.oid=p.polrelid join pg_class c on c.oid=c2.oid join pg_namespace n on n.oid=c.relnamespace where n.nspname='gymos'")).rows.map(r=>r.polname.toLowerCase()+'@'+r.relname.toLowerCase());
const trg=(await c.query("select t.tgname from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='gymos' and not t.tgisinternal")).rows.map(r=>r.tgname.toLowerCase());
const idx=(await c.query("select i.relname from pg_index x join pg_class i on i.oid=x.indexrelid join pg_class c on c.oid=x.indrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='gymos'")).rows.map(r=>r.relname.toLowerCase());
const has={tables:new Set(t),funcs:new Set(f),policies:new Set(pol),triggers:new Set(trg),indexes:new Set(idx)};
await c.query("create table if not exists gymos.schema_migrations(name text primary key, applied_at timestamptz not null default now())");
const verified=[],excluded=[];
for(const file of files){
  const exp=expected(readFileSync(dir+file,'utf8').replace(/^\s*--.*$/gm,''));
  const total=[...exp.tables,...exp.funcs,...exp.policies,...exp.triggers,...exp.indexes].length;
  const missing=[];
  for(const k of ['tables','funcs','policies','triggers','indexes']) for(const n of exp[k]) if(!has[k].has(n)) missing.push(k+':'+n);
  if(total>0 && missing.length===0) verified.push(file); else excluded.push(file+(total===0?' (no detectable objects)':' (missing '+missing.length+')'));
}
for(const name of verified) await c.query("insert into gymos.schema_migrations(name) values($1) on conflict do nothing",[name]);
const cnt=await c.query('select count(*)::int as n from gymos.schema_migrations');
console.log('files', files.length, 'verified_and_recorded', verified.length, 'ledger_rows', cnt.rows[0].n);
console.log('excluded', excluded.length);
for(const e of excluded) console.log('  -', e);
await c.end();
