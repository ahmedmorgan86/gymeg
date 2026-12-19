import {readFileSync} from 'node:fs';
import {Client} from 'pg';
const V='/home/sandbox/.vault/supabase-gymeg-database-32cc9e/';
let user=readFileSync(V+'username','utf8').trim();
if(!user.includes('.')) user=user+'.aynycpumwcopbnkbkqhr';
const pass=readFileSync(V+'password','utf8').trim();
const dir='/tmp/g4/supabase/migrations/';
const files=['20261121160000_workspace_member_rows_index.sql','20261121200000_visit_day_index.sql','20261121220000_payment_day_index.sql','20261121230000_visit_member_branch_day.sql','20261121240000_visit_open_branch.sql','20261122070000_member_summary_branch.sql','20261218000000_whatsapp_messages_inbox_keyset.sql'];
const c=new Client({host:'aws-0-eu-central-1.pooler.supabase.com',port:5432,database:'postgres',user,password:pass,ssl:{rejectUnauthorized:false},statement_timeout:300000});
await c.connect();
for(const file of files){
  const sql=readFileSync(dir+file,'utf8');
  const cleaned=sql.replace(/^--.*$/gm,'');
  const stmts=Array.from(cleaned.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX[\s\S]*?;/gi)).map(m=>m[0].replace(/;$/,''));
  for(let raw of stmts){
    raw=raw.trim();
    const name=(raw.match(/INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?(?:gymos\.)?"?([a-z0-9_]+)"?/i)||[])[1];
    let stmt=raw;
    if(!/CONCURRENTLY/i.test(stmt)) stmt=stmt.replace(/CREATE\s+(UNIQUE\s+)?INDEX\s+/i,(m,u)=>'CREATE '+(u||'')+'INDEX CONCURRENTLY ');
    try{
      await c.query(stmt);
      const ex=await c.query("select to_regclass($1) is not null as ok",['gymos.'+name]);
      // A CONCURRENTLY build that fails leaves an invalid index that still shows in pg_index,
      // so existence is not proof: read indisvalid and fail loudly when it is false.
      const valid=await c.query("select coalesce((select i.indisvalid from pg_index i where i.indexrelid=to_regclass($1)),false) as valid",['gymos.'+name]);
      if(!valid.rows[0].valid) throw new Error('index invalid after build: run REINDEX INDEX CONCURRENTLY gymos.'+name);
      console.log('OK   '+name+' exists='+ex.rows[0].ok+' valid='+valid.rows[0].valid);
    }catch(e){
      console.log('FAIL '+name+' :: '+String(e.message).slice(0,200));
    }
  }
}
const left=await c.query("select count(*)::int as n from pg_index x join pg_class i on i.oid=x.indexrelid join pg_class t on t.oid=x.indrelid join pg_namespace n2 on n2.oid=t.relnamespace where n2.nspname='gymos'");
console.log('total_indexes_now', left.rows[0].n);
await c.end();
