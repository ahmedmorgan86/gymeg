import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const panel=readFileSync(new URL('../app/commercial-panel.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
test('The owner portal follows the stored theme choice instead of forcing a light shell',()=>{
 // 19 December: every public surface reads one stored choice through usePublicTheme, so the
 // portal cannot disagree with the page around it any more. The pin names the one hook that
 // answers the question instead of the older per-page preference call.
 assert.match(panel,/usePublicTheme\(\)/);
 assert.match(panel,/data-color-mode=\{theme\}/);
 assert.doesNotMatch(panel,/data-color-mode="light"/);
 assert.match(panel,/setTheme\(theme==='dark'\?'light':'dark'\)/);
 const hook=readFileSync(new URL('../app/use-public-theme.ts',import.meta.url),'utf8');
 assert.match(hook,/const KEY = 'gymos\.public-theme'/,'one key for every public page');
 assert.match(hook,/localStorage\.getItem\(KEY\)/,'the stored choice is what the hook reads');
 assert.match(hook,/prefers-color-scheme: light/,'and the system preference decides only while nothing is stored');
});
test('The page around the portal matches the shell in both modes',()=>{
 assert.match(css,/body:has\(\.commercial-shell\[data-color-mode=light\]\)\{background:#F5F3FF;color-scheme:light\}/);
 assert.match(css,/body:has\(\.commercial-shell\[data-color-mode=dark\]\)\{background:#12101C;color-scheme:dark\}/);
});
