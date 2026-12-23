import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

// Group (a) of Ahmed's rule: the destructive buttons. Each one must go through ConfirmButton, which
// asks once before it writes; the raw <button onClick={()=>void mutate(...)}> form must be gone.
// The live check for every button comes after the deploy - this test only proves no site was left
// calling the write directly.
const SITES=[
 ['app/guests-panel.tsx','guest.revoke'],
 ['app/guests-panel.tsx','company.archive'],
 ['app/addons-panel.tsx','addon.archive'],
 ['app/promotions-panel.tsx','promotion.archive'],
 ['app/training-page.tsx','training.archive'],
 ['app/training-page.tsx','training.stop'],
 ['app/commercial-panel.tsx','cancel'],
];

test('every destructive button asks before it writes',()=>{
 for(const [file,action] of SITES){
  const src=read(file);
  const i=src.indexOf(`'${action}'`);
  assert.ok(i>0,`${file}: ${action} still exists`);
  const open=src.lastIndexOf('<ConfirmButton',i);
  const openBtn=src.lastIndexOf('<button',i);
  assert.ok(open>openBtn,`${file}: ${action} is not inside a ConfirmButton - it would write on one click`);
  const block=src.slice(open,i);
  assert.match(block,/question=/ ,`${file}: ${action} asks nothing`);
  assert.match(block,/onConfirm=/ ,`${file}: ${action} has no confirmed action`);
 }
});

test('the irreversible ones say they cannot be undone',()=>{
 for(const [file,action] of [['app/guests-panel.tsx','guest.revoke'],['app/training-page.tsx','training.stop'],['app/commercial-panel.tsx','cancel']]){
  const src=read(file);
  const i=src.indexOf(`'${action}'`);
  const block=src.slice(src.lastIndexOf('<ConfirmButton',i),i);
  assert.match(block,/irreversible/,`${file}: ${action} does not warn that it cannot be undone`);
 }
});
