// The sign-in submit is the site's main action, so it reads the same tokens every other primary
// button reads: one colour, one radius, one shadow, a press that moves, and a busy state that says
// so in the markup. Before this, the button carried the global `primary` class and a module rule
// that hardcoded its own gradient, so no `:active` rule reached it at all and a screen reader was
// told nothing while the form was submitting.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(new URL(p,import.meta.url),'utf8');
const login=read('../app/sign-in/login.tsx');
const css=read('../app/sign-in/login.module.css');

test('the sign-in submit reads the button tokens instead of its own gradient',()=>{
  const rule=css.match(/\.card \.submit\{([^}]*)\}/)?.[1]??'';
  assert.match(rule,/background:var\(--btn-bg\)/,'background comes from --btn-bg');
  assert.match(rule,/border-radius:var\(--btn-r\)/,'radius comes from --btn-r');
  assert.match(rule,/box-shadow:var\(--btn-shadow\)/,'shadow comes from --btn-shadow');
  assert.doesNotMatch(rule,/#7C3AED|#8B2FE0|linear-gradient/,'no hardcoded action colour is left in the rule');
});

test('the sign-in submit has a press state that actually reaches it',()=>{
  assert.match(css,/\.card \.submit:active:not\(:disabled\)\{[^}]*transform:scale\(\.96\)!important/,'press scales to .96 and wins over the global !important press rule');
  assert.match(css,/\.card \.submit:hover:not\(:disabled\)\{[^}]*var\(--btn-bg-hover\)/,'hover uses the hover token');
});

test('the sign-in submit announces that it is busy, and shows it',()=>{
  assert.match(login,/aria-busy=\{busy\}/,'aria-busy follows the busy state');
  assert.match(css,/\.card \.submit\[aria-busy="true"\]::after\{[^}]*animation:btn-spin/,'a spinner joins the label');
  assert.match(css,/\.card \.submit:disabled\[aria-busy="true"\]\{[^}]*var\(--btn-bg\)/,'a busy button keeps the action colour');
});

test('the token classes win the press they declare',()=>{
  const tokens=read('../app/buttons.css');
  for(const sel of ['.btn-primary:active:not(:disabled)','.btn-secondary:active:not(:disabled)','.btn-destructive:active:not(:disabled)'])
    assert.match(tokens,new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' \\{[^}]*scale\\(0\\.96\\) !important'),sel+' carries !important');
});

test('the button carries one styling layer, not two that fight',()=>{
  assert.doesNotMatch(login,/className=\{"primary "\+styles\.submit\}/,'the global primary class is gone from the submit');
  assert.match(login,/className=\{styles\.submit\}/,'the module class is the only class on the submit');
});

test('a reduced-motion reader gets no press scale, even with the !important that wins the cascade',()=>{
  const block=css.match(/@media\(prefers-reduced-motion:reduce\)\{\.card \.submit\{[^}]*\}\.card \.submit:active:not\(:disabled\)\{([^}]*)\}/)?.[1]??'';
  assert.match(block,/transform:none!important/,'the reduced-motion override carries !important');
  const tokens=read('../app/buttons.css');
  assert.match(tokens,/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.btn-primary:active:not\(:disabled\)[\s\S]*?transform: none !important/,'the token classes do the same');
});

test('every submit on the sign-in screen reads the same module and says when it is busy',()=>{
  const phone=read('../app/sign-in/phone-login.tsx');
  assert.equal((phone.match(/className=\{styles\.submit\}/g)??[]).length,2,'both phone submits use the module class');
  assert.equal((phone.match(/aria-busy=\{busy\}/g)??[]).length,2,'both phone submits announce busy');
  assert.doesNotMatch(phone,/'primary ' \+ styles\.submit/,'no phone submit keeps the redundant global primary class');
});
