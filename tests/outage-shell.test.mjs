import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shellLatch} from '../app/lib/outage-shell.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const offline=read('app/use-offline.ts');
const workspace=read('app/workspace.tsx');

test('the shell is prepared once per outage, and only after a recovery', () => {
  const latch=shellLatch();
  assert.equal(latch.take(),false,'an app that never saw an outage owes no preparation');
  latch.beginOutage();
  assert.equal(latch.take(),false,'nothing is prepared while the service is still down');
  latch.recovered();
  assert.equal(latch.take(),true);
  assert.equal(latch.take(),false,'once per outage');
  latch.recovered();
  assert.equal(latch.take(),false,'a second successful load in the same outage does not prepare again');
});

test('the next outage owes its own preparation', () => {
  const latch=shellLatch();
  latch.beginOutage();latch.recovered();
  assert.equal(latch.take(),true);
  latch.beginOutage();latch.recovered();
  assert.equal(latch.take(),true);
});

test('an outage that ends and starts again without a preparation still owes exactly one', () => {
  const latch=shellLatch();
  latch.beginOutage();
  latch.beginOutage();
  latch.recovered();
  assert.equal(latch.take(),true);
  assert.equal(latch.take(),false);
});

test('the queue drains only after the preparation has been tried', () => {
  const sync=offline.slice(offline.indexOf('async function sync(wanted?:string)'),offline.indexOf('async function syncUnlocked'));
  assert.match(sync,/^async function sync\(wanted\?:string\):Promise<boolean>\{await prepareShellBeforeDrain\(\);/,'the drain waits for the shell');
  assert.match(offline,/async function prepareShellBeforeDrain\(\)\{if\(!shell\.current\.take\(\)\)return;try\{await Promise\.race\(\[prepareShell\(\),new Promise<void>\(resolve=>setTimeout\(resolve,20000\)\)\]\);\}catch\{\}\}/);
});

test('the preparation is bounded, so a service worker that never becomes ready cannot hold the queue', () => {
  const body=/async function prepareShellBeforeDrain\(\)\{[^\n]*\}/.exec(offline)?.[0]??'';
  assert.match(body,/Promise\.race/);
  assert.match(body,/20000/);
});

test('preparing the shell never turns the offline copy preference on', () => {
  const body=/async function prepareShellBeforeDrain\(\)\{[^\n]*\}/.exec(offline)?.[0]??'';
  assert.doesNotMatch(body,/offline-enabled/);
  assert.doesNotMatch(body,/offline-profile/);
  assert.doesNotMatch(body,/enableOfflineCopy/);
  const prepare=offline.slice(offline.indexOf('async function prepareShell()'),offline.indexOf('const shell=useRef'));
  assert.doesNotMatch(prepare,/localStorage\.setItem/,'the preparation writes no preference at all');
});

test('the outage brackets arm the latch and the recovery owes the preparation', () => {
  assert.equal((workspace.match(/offline\.outageBegan\(\);/g)??[]).length,2,'both the 503 answer and the transport failure');
  assert.equal((workspace.match(/offline\.outageEnded\(\);/g)??[]).length,2,'both success paths');
  assert.match(workspace,/if\(response\.status===503\|\|data\.error==="unavailable"\)\{setServiceDown\(true\);offline\.outageBegan\(\);/);
  assert.match(workspace,/\}catch\(e\)\{setServiceDown\(true\);offline\.outageBegan\(\);/);
  assert.match(workspace,/serviceOk\(\);offline\.outageEnded\(\);/);
});

test('the hook exposes the outage brackets to the workspace', () => {
  assert.match(offline,/return\{outageBegan,outageEnded,online:online&&reachable,/);
});

test('a full pending list says not recorded, never saved', () => {
  assert.match(offline,/catch\(error\)\{notify\(error instanceof Error&&error\.message==='queueFull'\?keepCopy\(ar\)\.full:/);
});
