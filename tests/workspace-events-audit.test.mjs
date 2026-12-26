import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';

const root=new URL('..',import.meta.url).pathname;
const store=readFileSync(join(root,'app/lib/entity-store.ts'),'utf8');

function walk(dir,out=[]){
  for(const name of readdirSync(dir)){
    const p=join(dir,name);
    if(name==='node_modules'||name==='.git'||name==='.next')continue;
    const st=statSync(p);
    if(st.isDirectory())walk(p,out);
    else if(/\.(ts|tsx|mjs|js)$/.test(name))out.push(p);
  }
  return out;
}

// Every row that leaves gymos.gym_entities has to leave a trace. On 26 December 2026 Morgan Club
// lost all four product rows while its stock lots and sales stayed, and workspace_events held no
// entity.delete for products at all - so the question "who removed them" had no answer. These
// tests hold the two rules that make that answerable: a delete can only happen where the audit row
// is written, and a write whose audit fails does not commit.

test('a failed audit stops the save, and only a missing table is tolerated', () => {
  const block=store.split("catch(eventErr){")[1].split("if(first||restore||")[0];
  assert.match(block,/if\(code==='42P01'\)\{console\.warn\(/,'a deployment without the table still saves, as before');
  assert.match(block,/else throw eventErr;/,'any other audit failure fails the write instead of console.warn');
  assert.doesNotMatch(block,/console\.warn\('\[Workspace Events Safe Rollback\]',eventErr\);\s*\}/,'the warn is no longer the end of the catch for a real failure');
});

test('the only statements that delete entities are the two inside the audited transaction', () => {
  const hits=[];
  for(const file of walk(join(root,'app')).concat(walk(join(root,'scripts')))){
    const text=readFileSync(file,'utf8');
    const lines=text.split('\n');
    lines.forEach((line,index)=>{if(/DELETE FROM gymos\.gym_entities/.test(line))hits.push(file.replace(root,'')+':'+(index+1));});
  }
  const files=[...new Set(hits.map(h=>h.split(':')[0]))];
  assert.deepEqual(files,['app/lib/entity-store.ts'],'a new file deleting entities would need its own audit trail, so it fails here first');
  assert.equal(hits.length,2,'the removed loop and the position trim are the only two');
});

test('every removal in the transaction reaches the audit rows', () => {
  assert.match(store,/changes=entityChanges\(before\.entities,after\.entities,first\),\{removed\}=changes/,'removals come from one diff');
  assert.match(store,/if\(slice\)removed\.push\(\.\.\.await sliceTrims\(client,owner,slice\)\);[\s\S]*?\.\.\.removed\.map\(r=>\(\{id:crypto\.randomUUID\(\),event_type:'entity\.delete'/,'the trims are appended before the audit rows are built, so they are logged too');
  assert.match(store,/event_type:'entity\.delete'/,'and each removal becomes an entity.delete row');
});
