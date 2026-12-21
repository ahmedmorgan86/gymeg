import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');

test('internal shells share the purple control-room primitives', () => {
  const css = read('app/gymeg-design.css');
  assert.match(css, /Internal polish/);
  assert.match(css, /\.app-shell \.section-head:after\{[^}]*--gx-grad/);
  assert.match(css, /\.app-shell \.tabs button\.active[^{]*\{[^}]*--gx-purple/);
  assert.match(css, /\.app-shell \.empty-state,\.app-shell \.empty\{[^}]*dashed/);
  assert.match(css, /\.commercial-shell th\{[^}]*--gx-purple/);
  assert.match(css, /\.modal\{[^}]*--gx-radius-card/);
});

test('standalone internal modules carry the purple system', () => {
  for (const f of [
    'app/platform/platform-board.module.css',
    'app/operations.module.css',
    'app/device-center.module.css',
    'app/member-console.module.css',
    'app/assistant-panel.module.css',
    'app/sales-panel.module.css',
    'app/member/member-design.css',
    'app/consent/[token]/consent.module.css',
    'app/status/status.module.css',
  ]) {
    assert.match(read(f), /Internal polish/, f);
    assert.match(read(f), /--gx-purple/, f);
  }
});

test('announcements no longer hardcode slate/yellow inline colours', () => {
  const s = read('app/announcements.tsx');
  assert.doesNotMatch(s, /#94a3b8|#334155|#1e293b|#eab308|#3b82f6/);
  assert.match(s, /--gx-purple/);
});
