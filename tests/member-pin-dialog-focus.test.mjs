import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The change-PIN dialog has to be usable with a keyboard alone: focus lands on the first
// field, Tab and Shift+Tab stay inside it, Escape closes it, and closing puts focus back
// where it was. Radix supplies all of that for the console's archive dialog, so this file
// only has to pin the hand-written one.

const source=readFileSync(new URL('../app/member/member-pin-dialog.tsx',import.meta.url),'utf8');

test('focus lands on the first field, falling back to the first button', () => {
 assert.match(source,/querySelector<HTMLElement>\('input:not\(\[type=hidden\]\),select,textarea'\)\?\?root\.current\?\.querySelector<HTMLElement>\('button'\)/,'first field, then first button');
 assert.doesNotMatch(source,/root\.current\?\.querySelector<HTMLElement>\('button'\)\?\.focus\(\)/,'the Close button is no longer the first stop');
});

test('Escape closes the dialog and the focus trap covers both directions', () => {
 assert.match(source,/e\.key==='Escape'/,'Escape is handled');
 assert.match(source,/if\(e\.key!=='Tab'\)return;/,'only Tab is trapped');
 assert.match(source,/!e\.shiftKey&&active===last/,'Tab from the last element wraps to the first');
 assert.match(source,/e\.shiftKey&&\(active===first/,'Shift+Tab from the first element wraps to the last');
});

test('closing returns focus to whatever opened the dialog', () => {
 assert.match(source,/const previous=document\.activeElement as HTMLElement\|null/,'the opener is remembered');
 assert.match(source,/previous\?\.focus\(\)/,'and refocused on unmount');
});
