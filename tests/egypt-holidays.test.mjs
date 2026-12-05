import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../app/lib/egypt-holidays.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, createRequire(import.meta.url));
const { egyptHolidays, holidayOn } = mod.exports;

test('parses holidays and finds a date', async () => {
  const f = async () => new Response(JSON.stringify([{ date: '2026-01-07', name: 'Coptic Christmas' }, { date: 'bad', name: 'x' }]), { status: 200 });
  const list = await egyptHolidays(2026, f);
  assert.deepEqual(list, [{ date: '2026-01-07', name: 'Coptic Christmas' }]);
  assert.equal(holidayOn(list, '2026-01-07')?.name, 'Coptic Christmas');
  assert.equal(holidayOn(list, '2026-01-08'), undefined);
});

test('fails soft on errors and bad input', async () => {
  assert.deepEqual(await egyptHolidays(2026, async () => { throw new Error('down'); }), []);
  assert.deepEqual(await egyptHolidays(2026, async () => new Response('x', { status: 500 })), []);
  assert.deepEqual(await egyptHolidays(1, async () => { throw new Error('no'); }), []);
});
