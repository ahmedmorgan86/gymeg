import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('every refusal in the restore path names a reason', () => {
  const v3 = read('app/lib/backup-v3.ts');
  const bare = v3.match(/TransferError\('invalidBackup',400\)/g) ?? [];
  assert.deepEqual(bare, [], 'a refusal without a reason is a dead end for whoever has to diagnose it');
  const named = v3.match(/TransferError\('invalidBackup',400,'[a-z.]+'\)/g) ?? [];
  assert.ok(named.length >= 25, `expected the restore checks to name their reasons, found ${named.length}`);
  assert.ok(new Set(named).size >= 15, 'the reasons must distinguish the checks, not repeat one label everywhere');
});

test('a transfer error carries the reason in its message as well as its field', () => {
  const transfer = read('app/lib/backup-transfer.ts');
  assert.match(transfer, /reason\?:string/);
  assert.match(transfer, /reason\?`\$\{code\}: \$\{reason\}`:code/);
});

test('the route returns the reason and logs it', () => {
  const route = read('app/api/backup/route.ts');
  assert.deepEqual(route.match(/reply\(\{error:'invalidBackup'\},400\)/g) ?? [], [], 'a bare refusal tells the caller nothing');
  assert.match(route, /reason:error\.reason/, 'the thrown reason must reach the response');
  assert.match(route, /\[backup\] request refused/, 'the refusal must be logged');
  assert.match(route, /refusedBackup\('manifest\.tenant'/, 'a tenant mismatch must say so');
  assert.match(route, /refusedBackup\('confirm\.missing'/, 'a commit without the confirm word must say so');
  assert.match(route, /reason:'unclassified'/, 'an unexpected failure must still be logged as one, not silently filed as invalid');
});
