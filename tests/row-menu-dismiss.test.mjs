// The row menu has to open where it can be seen, and close the four ways a person expects.
//
// Measured on the live console (26 December 2026, 1112x800, 11 rows): the first row's trigger sat at
// y 655-695 and the list opened at 703-763; the last row's trigger sat at 332-372 and the list opened
// at 380-440 - both whole inside the viewport, because the list is drawn in a portal on document.body
// and placed by placeMenu instead of inside the scrolling table. A real mouse press on another
// element closed it, Escape closed it, and a scroll closed it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});

const {placeMenu}=await import('../app/lib/menu-placement.ts');
const menu=readFileSync(new URL('../app/row-menu.tsx',import.meta.url),'utf8');

const viewport={width:1112,height:800};
const row=(top,height=40,left=1000,width=56)=>({top,bottom:top+height,left,right:left+width,width});
const list={width:180,height:60};

test('the first row opens the list below the trigger, whole inside the screen', () => {
  const p=placeMenu(row(655),list,viewport);
  assert.equal(p.up,false,'there is room below the first row');
  assert.equal(p.top,703,'8px under the trigger, which is where it was measured on the live console');
  assert.equal(p.maxHeight,60,'the whole list fits, so nothing is cut');
  assert.ok(p.top+60<=viewport.height,'and it stays on screen');
});

test('the last row opens the list below too when the row is still on screen', () => {
  const p=placeMenu(row(332),list,viewport);
  assert.equal(p.up,false);
  assert.equal(p.top,380,'the live last-row position');
  assert.ok(p.top+60<=viewport.height);
});

test('a trigger at the bottom edge opens the list upwards instead of off screen', () => {
  const p=placeMenu(row(752),list,viewport);
  assert.equal(p.up,true,'no room below');
  assert.equal(p.top,752-8-60,'placed above the trigger');
  assert.ok(p.top>=8,'and never above the top margin');
});

test('on a narrow screen the list is pulled back inside the viewport', () => {
  const p=placeMenu(row(300,40,360,30),list,{width:390,height:844});
  assert.ok(p.left>=8,'never past the start edge');
  assert.ok(p.left+180<=390-8,'never past the end edge');
});

test('a pointer press outside closes the menu and a press inside does not', () => {
  assert.match(menu,/document\.addEventListener\('pointerdown',\s*onDown\)/,'the press is heard on the document, not only on the list');
  assert.match(menu,/if\s*\(list\.current\?\.contains\(target\)\s*\|\|\s*trigger\.current\?\.contains\(target\)\)\s*return;/,'a press on the list or the trigger is not "outside"');
  assert.match(menu,/setOpen\(false\)/,'and an outside press closes it');
});

test('Escape closes the menu and puts focus back on the trigger', () => {
  assert.match(menu,/document\.addEventListener\('keydown',\s*onKey\)/,'Escape is heard wherever focus sits');
  assert.match(menu,/if\s*\(event\.key\s*!==\s*'Escape'\)\s*return;/);
  assert.match(menu,/setOpen\(false\);\s*trigger\.current\?\.focus\(\);/,'closing returns focus to the button that opened it');
});

test('a scroll or a resize closes it instead of leaving it over a row that moved', () => {
  assert.match(menu,/window\.addEventListener\('scroll',\s*shut,\s*true\)/,'capture, so the table scrolling counts');
  assert.match(menu,/window\.addEventListener\('resize',\s*shut\)/);
});

test('the list is drawn on the document, not inside the scrolling table', () => {
  assert.match(menu,/createPortal/,'a list inside .table-scroll is cut at the box edge');
  assert.match(menu,/placeMenu\(/,'and its position comes from the shared placement rule');
});

test('every listener it adds is removed when the menu closes', () => {
  assert.match(menu,/document\.removeEventListener\('pointerdown',\s*onDown\)/);
  assert.match(menu,/document\.removeEventListener\('keydown',\s*onKey\)/);
  assert.match(menu,/window\.removeEventListener\('scroll',\s*shut,\s*true\)/);
  assert.match(menu,/window\.removeEventListener\('resize',\s*shut\)/);
});

// The renewal row in «المتابعة والدعم» drew the member's name and the «ملف العضو» button flush against
// each other: measured on the live site at 1112 and at 390, the name's inline-end edge and the button's
// inline-start edge were both at 718.4 (1112) and 216.6 (390) - a 0.0px gap, which is what made the
// text read as hidden behind the button. The rule is scoped to the button inside a preference row's
// first cell, so no other row in the card moves.
test('the member profile button in a preference row keeps 8px from the name', () => {
  const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
  assert.match(css,/\.preference-row>div>\.text-button\{margin-inline-start:8px\}/,'inline-start, so the gap lands on the leading edge in Arabic and in English alike');
});
