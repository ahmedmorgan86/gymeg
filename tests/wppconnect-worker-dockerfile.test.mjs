import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
const dir=new URL('../infra/wppconnect/worker/',import.meta.url);
const docker=readFileSync(new URL('Dockerfile',dir),'utf8');
const copies=docker.split('\n').filter(l=>/^COPY\s/.test(l)).map(l=>l.trim().split(/\s+/).slice(1,-1)).flat();
const copied=name=>copies.some(p=>p===name||p==='*.mjs'&&name.endsWith('.mjs')||p==='.');
test('every local import in the worker is copied into the image',()=>{
 const files=readdirSync(dir).filter(f=>f.endsWith('.mjs'));
 assert.ok(files.length>=3);
 for(const f of files){
  assert.ok(copied(f),f+' is not copied by the Dockerfile');
  const src=readFileSync(new URL(f,dir),'utf8');
  for(const m of src.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)){
   assert.ok(!m[1].startsWith('../'),f+' imports outside the worker folder: '+m[1]);
   const name=m[1].replace(/^\.\//,'');
   assert.ok(files.includes(name),f+' imports missing file '+name);
   assert.ok(copied(name),name+' is imported by '+f+' but not copied by the Dockerfile');
  }
 }
});
