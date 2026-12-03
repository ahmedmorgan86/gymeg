import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {enableOfflineCopy} from '../app/lib/offline-enable.ts';

test('a failed shell preparation rolls the stored state back and still reports the failure',async()=>{
 const calls=[];
 await assert.rejects(()=>enableOfflineCopy({persist:async()=>{calls.push('persist');},prepare:async()=>{calls.push('prepare');throw Error('prepareFailed');},rollback:async()=>{calls.push('rollback');}}),/prepareFailed/);
 assert.deepEqual(calls,['persist','prepare','rollback']);
});

test('a failed packet write rolls back without attempting the preparation',async()=>{
 const calls=[];
 await assert.rejects(()=>enableOfflineCopy({persist:async()=>{calls.push('persist');throw Error('quota');},prepare:async()=>{calls.push('prepare');},rollback:()=>{calls.push('rollback');}}),/quota/);
 assert.deepEqual(calls,['persist','rollback']);
});

test('a completed preparation keeps the stored state and never rolls back',async()=>{
 const calls=[];
 await enableOfflineCopy({persist:async()=>{calls.push('persist');},prepare:async()=>{calls.push('prepare');},rollback:()=>{calls.push('rollback');}});
 assert.deepEqual(calls,['persist','prepare']);
});

test('a failing rollback does not hide the original preparation error',async()=>{
 await assert.rejects(()=>enableOfflineCopy({persist:async()=>{},prepare:async()=>{throw Error('prepareFailed');},rollback:async()=>{throw Error('rollbackFailed');}}),/prepareFailed/);
});

test('the offline toggle enables through the rollback helper and clears both stored keys on failure',()=>{
 const source=readFileSync(new URL('../app/use-offline.ts',import.meta.url),'utf8');
 assert.match(source,/await enableOfflineCopy\(\{persist:/);
 assert.match(source,/prepare:prepareShell,rollback:async\(\)=>\{enabledRef\.current=false;setEnabled\(false\);/);
 assert.match(source,/rollback:async\(\)=>\{enabledRef\.current=false;setEnabled\(false\);localStorage\.removeItem\('gymos\.offline-profile'\);localStorage\.removeItem\('gymos\.offline-enabled'\);/);
});
