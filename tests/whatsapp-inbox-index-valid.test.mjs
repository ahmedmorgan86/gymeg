import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/migrations/20261218000000_whatsapp_messages_inbox_keyset.sql',import.meta.url),'utf8');
test('the inbox keyset index is on the production concurrent-build list, so the live table is never write-locked',()=>{
 const prod=readFileSync(new URL('../scripts/prod-indexes-apply.local.mjs',import.meta.url),'utf8');
 assert.match(prod,/20261218000000_whatsapp_messages_inbox_keyset\.sql/);
 assert.match(prod,/indisvalid/i);
 // The migration file itself stays a plain build so a fresh database and the PGlite harness can
 // apply it in one statement; production rewrites it to CONCURRENTLY and checks validity.
 assert.match(sql,/CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+whatsapp_messages_inbox_keyset_idx/i);
});
test('the migration refuses to be recorded as applied when the index is invalid',()=>{
 // An interrupted CONCURRENTLY build leaves an invalid index that still shows up in pg_index,
 // so the migration has to check indisvalid itself rather than trust that the statement ran.
 assert.match(sql,/pg_index/i);
 assert.match(sql,/indisvalid/i);
 assert.match(sql,/RAISE\s+EXCEPTION/i);
 assert.match(sql,/REINDEX\s+INDEX\s+CONCURRENTLY/i);
});
