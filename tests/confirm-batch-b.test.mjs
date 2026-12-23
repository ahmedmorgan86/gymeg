import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

// Round two of Ahmed's rule (23 December 2026): no single click writes anything. Support requests,
// the WhatsApp line, the home screen, the club theme, sample data, and the missing member cards.
// Each one now goes through ConfirmButton, which asks once before it writes; the raw
// <button onClick={() => void mutate(...)}> form must be gone. The live check for every button comes
// after the deploy - this test only proves no site was left calling the write directly.
const SITES=[
 ['app/support-requests/support-requests.tsx',"action: 'claim'"],
 ['app/support-requests/support-requests.tsx',"action: 'resolve'"],
 ['app/whatsapp-panel.tsx',"action: 'wpp.connect'"],
 ['app/whatsapp-panel.tsx',"action: 'wpp.refresh'"],
 ['app/whatsapp-panel.tsx',"action: 'wpp.disconnect'"],
 ['app/whatsapp-panel.tsx',"action: 'autoreply.delete'"],
 ['app/workspace.tsx','type:"pulse.evaluate"'],
 ['app/workspace.tsx','type:"pulse.decide"'],
 ['app/workspace.tsx','type:"class.book"'],
 ['app/workspace.tsx','type:"settings.save"'],
 ['app/workspace.tsx','type:"demo.seed"'],
 ['app/cards.tsx','type:"cards.issue"'],
];

const IRREVERSIBLE=[
 ['app/support-requests/support-requests.tsx',"action: 'resolve'"],
 ['app/whatsapp-panel.tsx',"action: 'wpp.disconnect'"],
 ['app/whatsapp-panel.tsx',"action: 'autoreply.delete'"],
];

const guarded=file=>[...read(file).matchAll(/<ConfirmButton\b[\s\S]*?<\/ConfirmButton>/g)].map(m=>m[0]);
const bare=file=>[...read(file).matchAll(/<button\b[\s\S]*?<\/button>/g)].map(m=>m[0]);

test('every write in round two asks before it writes',()=>{
 for(const [file,action] of SITES){
  const inside=guarded(file).filter(block=>block.includes(action));
  assert.ok(inside.length>0,`${file}: ${action} is not inside a ConfirmButton - it would write on one click`);
  for(const block of inside){
   assert.match(block,/question=/ ,`${file}: ${action} asks nothing`);
   assert.match(block,/onConfirm=/ ,`${file}: ${action} has no confirmed action`);
  }
  const still=bare(file).filter(block=>block.includes(action)&&/onClick/.test(block));
  assert.equal(still.length,0,`${file}: ${action} is still wired straight to a plain button`);
 }
});

test('the question says what is about to happen',()=>{
 for(const [file,action] of SITES){
  for(const block of guarded(file).filter(b=>b.includes(action))){
   const question=/question=(?:\{([\s\S]*?)\}\s+(?:detail|irreversible|confirmLabel|className|disabled|type|key|onConfirm)=|"([^"]+)")/.exec(block);
   assert.ok(question,`${file}: ${action} has no readable question`);
   const text=question[1]??question[2];
   assert.ok(text.length>10,`${file}: ${action} asks with a one-word question`);
  }
 }
});

test('the ones that cannot be undone say so',()=>{
 for(const [file,action] of IRREVERSIBLE){
  const block=guarded(file).find(b=>b.includes(action));
  assert.match(block,/irreversible/,`${file}: ${action} does not warn that it cannot be undone`);
 }
});
