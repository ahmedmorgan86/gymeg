import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The change-PIN dialog has to be usable with a keyboard alone: focus lands on the first
// field, Tab and Shift+Tab stay inside it, Escape closes it, and closing puts focus back
// where it was. That behaviour now lives in app/lib/use-dialog-focus.ts, shared with the
// console dialogs, and tests/dialog-focus.test.mjs runs the contract for real against a
// rendered dialog. This file pins the wiring, so the PIN dialog cannot quietly stop using
// it and fall back to a hand-rolled copy.

const dialog=readFileSync(new URL('../app/member/member-pin-dialog.tsx',import.meta.url),'utf8');
const hook=readFileSync(new URL('../app/lib/use-dialog-focus.ts',import.meta.url),'utf8');

test('focus lands on the first field, falling back to the first button', () => {
 assert.match(dialog,/useDialogFocus\(root,close,\{initial:'input:not\(\[type=hidden\]\),select,textarea',restoreTo\}\)/,'the dialog asks for the first field');
 assert.match(hook,/const target=initial\?root\.current\?\.querySelector<HTMLElement>\(initial\):null/,'the hook resolves that selector');
 assert.match(hook,/\(target\?\?root\.current\?\.querySelector<HTMLElement>\(FOCUSABLE\)\?\?root\.current\)\?\.focus\(\)/,'and falls back to the first control, never to nothing');
});

test('Escape closes the dialog and the focus trap covers both directions', () => {
 assert.match(hook,/event\.key==='Escape'\)\{event\.stopPropagation\(\);close\.current\(\)/,'Escape closes it');
 assert.match(hook,/if\(event\.key!=='Tab'\)return;/,'only Tab is trapped');
 assert.match(hook,/!event\.shiftKey&&active===last/,'Tab from the last element wraps to the first');
 assert.match(hook,/event\.shiftKey&&\(active===first/,'Shift+Tab from the first element wraps to the last');
});

test('closing returns focus to whatever opened the dialog', () => {
 assert.match(hook,/const previous=document\.activeElement as HTMLElement\|null/,'the opener is remembered');
 assert.match(hook,/const back=previous\?\.isConnected\?previous:restoreTo\?\.current/,'and restored on unmount, or the stable trigger when the opener has left the page');
 assert.match(dialog,/restoreTo\?:RefObject<HTMLElement\|null>/,'the dialog accepts that stable trigger');
});
