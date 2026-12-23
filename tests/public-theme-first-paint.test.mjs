import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// #1081: the public palette was keyed on main[data-public-theme], an attribute only the client
// could set, so the server always painted its placeholder and a reader whose choice was light saw
// the dark palette first. The palette is keyed on html[data-theme] now: the root layout renders it
// from the cookie, and the inline bootstrap writes it before anything is painted.
const site = readFileSync(new URL('../app/public-site.module.css', import.meta.url), 'utf8');
const buttons = readFileSync(new URL('../app/buttons.css', import.meta.url), 'utf8');
const home = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
const features = readFileSync(new URL('../app/features/features-site.tsx', import.meta.url), 'utf8');

test('no stylesheet keys a rule on the client-only placeholder', () => {
  for (const [name, css] of [['public-site.module.css', site], ['buttons.css', buttons]]) {
    assert.doesNotMatch(css, /\[data-public-theme/, `${name} still keys a rule on the placeholder`);
  }
});

test('the palette is keyed on the attribute the server can render', () => {
  assert.match(site, /:global\(html\[data-theme=dark\]\) \.site\{/, 'the dark palette follows html[data-theme]');
  assert.match(site, /:global\(html\[data-theme=light\]\) \.site\{/, 'the light palette follows html[data-theme]');
});

test('the public shells no longer carry the placeholder attribute', () => {
  for (const [name, source] of [['public-site.tsx', home], ['features-site.tsx', features]]) {
    assert.doesNotMatch(source, /data-public-theme/, `${name} still renders the placeholder`);
  }
});
