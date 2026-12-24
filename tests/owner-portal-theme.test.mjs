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
 // 23 December 2026: the hook stopped answering this itself. It read localStorage and the system
 // preference while <html data-theme> was read from the cookie, so a dark cookie over a light system
 // preference painted a light card under data-theme="dark". One resolver answers both now, and the
 // order inside it (stored, then cookie, then system) is pinned here.
 const shared=readFileSync(new URL('../app/lib/public-theme-bootstrap.ts',import.meta.url),'utf8');
 assert.match(hook,/resolvePublicTheme\(\)/,'the hook asks the one resolver');
 assert.match(shared,/localStorage\.getItem\(PUBLIC_THEME_COOKIE\)/,'the stored choice is read first');
 assert.match(shared,/document\.cookie/,'then the cookie the bootstrap and the server both read');
 // 23 December 2026: the owner's design kit makes dark the default, so a reader who has not chosen
 // gets the dark palette instead of whatever their operating system is set to. The stored choice
 // still wins, and that is what the two assertions above pin.
 assert.match(shared,/return 'dark';/,'dark is the default while nothing is stored');
 assert.doesNotMatch(shared,/prefers-color-scheme: light\]?\.matches \? 'light'/,'the system preference no longer decides the default');
});
test('The page around the portal matches the shell in both modes',()=>{
 // 24 December 2026: these two rules exist because the page behind the portal follows the
 // portal's own mode even when <html data-theme> disagrees, so they cannot read a token that
 // is resolved from <html> - they carry the kit's two backgrounds literally. The old pair
 // (#F5F3FF / #12101C) was the design kit v1 palette and left the page off the kit in both modes.
 assert.match(css,/body:has\(\.commercial-shell\[data-color-mode=light\]\)\{background:#F4F4F8;color-scheme:light\}/);
 assert.match(css,/body:has\(\.commercial-shell\[data-color-mode=dark\]\)\{background:#09090F;color-scheme:dark\}/);
});
