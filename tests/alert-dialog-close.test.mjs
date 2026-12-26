// Every alert dialog carries a way out that is not one of the two answers.
//
// 26 December 2026: the shared confirm dialog got an X, but thirteen dialogs in member-console,
// backup-panel and team-page draw AlertDialogContent by hand and had no close button at all - the
// only way out was «إلغاء» or «تأكيد», and on a destructive question a wrong press is a write. The
// X now lives in the primitive, so a new hand-rolled dialog inherits it instead of having to
// remember it. These tests hold that rule at the source, because the failure mode is a screen
// nobody re-measured.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';

const root=new URL('..',import.meta.url).pathname;
const read=(p)=>readFileSync(join(root,p),'utf8');
const primitive=read('components/ui/alert-dialog.tsx');
const shared=read('components/ui/use-confirm-dialog.tsx');

function walk(dir,out=[]){
  for(const name of readdirSync(join(root,dir))){
    const rel=join(dir,name),full=join(root,rel);
    if(statSync(full).isDirectory()){if(name!=='node_modules')walk(rel,out);}
    else if(/\.tsx$/.test(name))out.push(rel);
  }
  return out;
}

test('the primitive draws a close button unless the caller says it has its own', () => {
  assert.match(primitive, /showClose = true/, 'the default is on, so a new dialog cannot forget it');
  assert.match(primitive, /aria-label=\{closeLabel\}/, 'the button is named for a screen reader');
  assert.match(primitive, /className="dialog-close"/, 'and carries the 44x44 style the shared dialog already used');
  assert.match(primitive, /showClose \? \(/, 'rendered conditionally, so the shared dialog is not doubled');
  assert.match(primitive, /\{children\}/, 'and the dialog body still renders after it');
});

test('the shared confirm dialog keeps its own X and asks for no second one', () => {
  assert.match(shared, /showClose=\{false\}/, 'it draws the X itself, so the primitive must not add one');
  assert.match(shared, /aria-label="إغلاق"/, 'and that X is still the one that closes it');
});

test('no screen turns the X off', () => {
  // The two definition files are skipped: the primitive documents the opt-out in a comment, and the
  // shared dialog is the one caller allowed to take it.
  const own=new Set(['components/ui/alert-dialog.tsx','components/ui/use-confirm-dialog.tsx']);
  const files=walk('app').concat(walk('components'));
  const offenders=files.filter((f)=>!own.has(f)&&/showClose=\{false\}/.test(read(f)));
  assert.deepEqual(offenders, [], `only the shared confirm dialog may suppress the X: ${offenders.join(', ')}`);
});

test('every hand-rolled dialog goes through the primitive, not a bare Radix content', () => {
  const files=walk('app');
  const raw=files.filter((f)=>/<AlertDialogPrimitive\.Content/.test(read(f)));
  assert.deepEqual(raw, [], `a dialog that draws Radix content itself gets no X: ${raw.join(', ')}`);
});
