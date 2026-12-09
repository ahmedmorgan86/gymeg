// Read-only: for every file in supabase/migrations, list the objects it creates and check whether
// they exist in the target database. Dry run only (SELECTs). Used to baseline production's
// gymos.schema_migrations against what is actually there. Never writes.
import {readdirSync,readFileSync} from 'node:fs';
import {Client} from 'pg';

const dir=new URL('../supabase/migrations/',import.meta.url);
const files=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
const sqlOf=f=>readFileSync(new URL(f,dir),'utf8');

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

const url=process.env.DATABASE_URL;
if(!url){console.error('set DATABASE_URL');process.exit(2);}
const c=new Client({connectionString:url,ssl:{rejectUnauthorized:false},connectionTimeoutMillis:10000,statement_timeout:20000});
await c.connect();
const t=(await c.query("select table_name from information_schema.tables where table_schema='gymos'")).rows.map(r=>r.table_name.toLowerCase());
const f=(await c.query("select distinct p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='gymos'")).rows.map(r=>r.proname.toLowerCase());
const pol=(await c.query("select p.polname,c.relname from pg_policy p join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='gymos'")).rows.map(r=>r.polname.toLowerCase()+'@'+r.relname.toLowerCase());
const trg=(await c.query("select t.tgname from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='gymos' and not t.tgisinternal")).rows.map(r=>r.tgname.toLowerCase());
const idx=(await c.query("select i.relname from pg_index x join pg_class i on i.oid=x.indexrelid join pg_class c on c.oid=x.indrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='gymos'")).rows.map(r=>r.relname.toLowerCase());
const has={tables:new Set(t),funcs:new Set(f),policies:new Set(pol),triggers:new Set(trg),indexes:new Set(idx)};
const ledger=(await c.query("select to_regclass('gymos.schema_migrations') is not null as ok")).rows[0].ok
  ? (await c.query('select name from gymos.schema_migrations')).rows.map(r=>r.name) : null;
await c.end();

const rows=[];
for(const file of files){
  const exp=expected(sqlOf(file));
  const missing=[];
  for(const k of ['tables','funcs','policies','triggers','indexes'])
    for(const name of exp[k]) if(!has[k].has(name)) missing.push(k.replace(/s$/,'')+':'+name);
  const total=[...exp.tables,...exp.funcs,...exp.policies,...exp.triggers,...exp.indexes].length;
  rows.push({file,objects:total,missing,verdict:total===0?'no-detectable-objects':missing.length===0?'present':'INCOMPLETE'});
}
const incomplete=rows.filter(r=>r.verdict==='INCOMPLETE');
const empty=rows.filter(r=>r.verdict==='no-detectable-objects');
console.log(JSON.stringify({files:rows.length,ledger_exists:ledger!==null,ledger_rows:ledger?ledger.length:0,
  present:rows.length-incomplete.length-empty.length,incomplete:incomplete.length,no_objects:empty.length},null,0));
for(const r of incomplete)console.log('INCOMPLETE',r.file,'missing',r.missing.slice(0,8).join(','),r.missing.length>8?`(+${r.missing.length-8})`:'');
for(const r of empty)console.log('NO-OBJECTS',r.file);
