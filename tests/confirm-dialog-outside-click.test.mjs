// A confirm dialog closes four ways: the X, the back button, Esc, and a click outside.
// The outside click is the one that regressed twice, so its wiring is asserted here:
// Radix's AlertDialog drops a caller's onInteractOutside (its .d.ts omits the prop and its
// implementation overwrites it with preventDefault), so the dialog reads the press on the
// overlay instead. These checks fail if either half of that chain breaks.
import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(new URL(p,import.meta.url),'utf8');
const hook=read('../components/ui/use-confirm-dialog.tsx');
const base=read('../components/ui/alert-dialog.tsx');

test('the confirm dialog never relies on onInteractOutside, which Radix overwrites',()=>{
  assert.equal(/onInteractOutside/.test(hook),false,'use-confirm-dialog must not pass onInteractOutside');
  assert.equal(/onPointerDownOutside/.test(hook),false,'use-confirm-dialog must not pass onPointerDownOutside');
});

test('the outside press is read on the overlay and answers no',()=>{
  assert.match(hook,/onOverlayPointerDown=\{/,'the dialog hands its outside handler to the overlay');
  const handler=hook.slice(hook.indexOf('onOverlayPointerDown={'));
  const body=handler.slice(0,handler.indexOf('}}')+2);
  assert.match(body,/settled\.current/,'a committed answer is never overwritten by a click');
  assert.match(body,/finish\(null\)/,'a click outside resolves the question as no');
});

test('AlertDialogContent forwards the overlay press to the overlay element',()=>{
  assert.match(base,/onOverlayPointerDown\?: React\.PointerEventHandler<HTMLDivElement>/,'the prop is typed on the content');
  assert.match(base,/<AlertDialogOverlay onPointerDown=\{onOverlayPointerDown\}/,'the prop reaches the overlay, not the content');
});
