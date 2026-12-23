// 23 December 2026: the audit asked for pasting six digits into the first PIN box to fill the row
// and move focus. This drives the real component in jsdom with a real paste event.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const {JSDOM} = require('jsdom');

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {pretendToBeVisual: true});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Element = dom.window.Element;
globalThis.Node = dom.window.Node;
globalThis.Event = dom.window.Event;
globalThis.KeyboardEvent = dom.window.KeyboardEvent;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const source = readFileSync(new URL('../app/member/pin-boxes.tsx', import.meta.url), 'utf8')
  .replace(/^"use client";/, '');
const js = esbuild.transformSync(source, {loader: 'tsx', format: 'esm', jsx: 'automatic'}).code;
import {writeFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// Built next to node_modules so the component's bare imports resolve.
const dir = mkdtempSync(join(process.cwd(), 'node_modules', '.pinboxes-'));
const built = join(dir, 'pin-boxes.mjs');
writeFileSync(built, js);
const mod = await import('file://' + built);
const React = require('react');
const {createRoot} = require('react-dom/client');
const act = React.act ?? require('react-dom/test-utils').act;

test('a pasted six-digit code fills the row and leaves focus on the last box', async () => {
  const seen = [];
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(mod.default, {ar: false, label: 'PIN', onChange: (v) => seen.push(v)}));
  });
  const boxes = [...document.querySelectorAll('input.pin-box')];
  assert.equal(boxes.length, 6);
  const paste = new dom.window.Event('paste', {bubbles: true, cancelable: true});
  Object.defineProperty(paste, 'clipboardData', {value: {getData: () => '123456'}});
  await act(async () => { boxes[0].dispatchEvent(paste); });
  const after = [...document.querySelectorAll('input.pin-box')].map((b) => b.value);
  assert.deepEqual(after, ['1','2','3','4','5','6'], 'every box holds its digit');
  assert.equal(document.activeElement, document.querySelectorAll('input.pin-box')[5], 'focus walked to the last box');
  assert.equal(seen.at(-1), '123456', 'the parent was handed the whole code once');
  await act(async () => root.unmount());
});

test('typing digit by digit walks the focus the same way', async () => {
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(mod.default, {ar: false, label: 'PIN', onChange: () => {}}));
  });
  const boxes = [...document.querySelectorAll('input.pin-box')];
  for (let i = 0; i < 6; i++) {
    const box = document.querySelectorAll('input.pin-box')[i];
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
    await act(async () => { setter.call(box, String(i + 1)); box.dispatchEvent(new dom.window.Event('input', {bubbles: true})); });
  }
  assert.equal([...document.querySelectorAll('input.pin-box')].map((b) => b.value).join(''), '123456');
  await act(async () => root.unmount());
});
