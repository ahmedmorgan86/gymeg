// 23 December 2026: the in-app panel already had chips, a «بكتب…» state and action buttons; the
// public embed answered with a bare «/pricing» to copy. The embed's paths are real links now.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the public embed turns a path in an answer into a pressable link', () => {
  const src = read('public/embed/gymeg-assistant.js');
  assert.match(src, /function renderReply\(line, text\)/, 'the reply has its own renderer');
  assert.match(src, /link\.href = piece/, 'the path becomes an anchor, not text');
  assert.match(src, /renderReply\(pending, result\.data\.reply\)/, 'the answer goes through it');
});

test('the public embed offers the same suggestions, as buttons that send themselves', () => {
  const src = read('public/embed/gymeg-assistant.js');
  assert.match(src, /suggestions: \['إيه الباقات والأسعار؟'/, 'Arabic suggestions');
  assert.match(src, /suggestions: \['What do the plans cost\?'/, 'and English ones');
  assert.match(src, /function chips\(\)/, 'one renderer for them');
  assert.match(src, /chip\.addEventListener\('click', function \(\) \{ ask\(suggestion\); \}\)/, 'pressing one asks it');
  assert.match(src, /said = true; chips\(\)/, 'they show before the first question');
  assert.match(src, /chips\(\); \}\)/, 'and again under an answer');
});

test('the in-app panel keeps its chips, its thinking state and its actions', () => {
  const src = read('app/assistant-panel.tsx');
  assert.match(src, /openers\.map\(\(suggestion\)/, 'suggested questions are buttons that send themselves');
  assert.match(src, /busy && \(/, 'the thinking state is tied to the request');
  assert.match(src, /message\.action/, 'an answer can carry the screen it opens');
});
