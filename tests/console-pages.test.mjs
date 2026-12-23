import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');

/** The Page union, read from the file that declares it. */
function pageIds() {
  const match = /type Page=([^;]+);/.exec(source);
  assert.ok(match, 'workspace.tsx still declares the Page union');
  return new Set([...match[1].matchAll(/"([a-zA-Z]+)"/g)].map((m) => m[1]));
}

test('every go() call names a page that exists', () => {
  const pages = pageIds();
  const calls = [...source.matchAll(/\bgo\("([a-zA-Z]+)"/g)].map((m) => m[1]);
  assert.ok(calls.length > 10, `found ${calls.length} go() calls`);
  for (const call of calls) assert.ok(pages.has(call), `go("${call}") is not a Page`);
});

test('the console home board sends each of its four tasks to a real page', () => {
  const pages = pageIds();
  const handler = /onTask=\{\(task\)=>\{([\s\S]*?)\}\}/.exec(source);
  assert.ok(handler, 'the board still has an onTask handler');
  const body = handler[1];
  for (const task of ['checkin', 'collect', 'members']) {
    assert.ok(body.includes(`task==="${task}"`), `the handler covers ${task}`);
  }
  assert.ok(body.trimEnd().endsWith('go("classes");'), 'classes is the last destination');
  const targets = [...body.matchAll(/go\("([a-zA-Z]+)"\)/g)].map((m) => m[1]);
  assert.equal(targets.length, 4, `four destinations, got ${targets.join(', ')}`);
  for (const target of targets) assert.ok(pages.has(target), `go("${target}") is not a Page`);
  // The dues card's «تحصيل» has to reach the dues tab, not the cash desk: that is where collecting lives.
  assert.match(body, /task==="collect"\)\{go\("operations"\);setOperationTab\("dues"\)/);
});
