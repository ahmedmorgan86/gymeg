import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const panel=readFileSync(new URL('../app/commercial-panel.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
test('The owner portal follows the stored theme choice instead of forcing a light shell',()=>{
 assert.match(panel,/usePreference<'light'\|'dark'>\('gymos\.public-theme','dark'\)/);
 assert.match(panel,/data-color-mode=\{theme\}/);
 assert.doesNotMatch(panel,/data-color-mode="light"/);
 assert.match(panel,/setTheme\(theme==='dark'\?'light':'dark'\)/);
});
test('The page around the portal matches the shell in both modes',()=>{
 assert.match(css,/body:has\(\.commercial-shell\[data-color-mode=light\]\)\{background:#F5F3FF;color-scheme:light\}/);
 assert.match(css,/body:has\(\.commercial-shell\[data-color-mode=dark\]\)\{background:#12101C;color-scheme:dark\}/);
});
