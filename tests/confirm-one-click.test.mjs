import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

// The eleven one-click writes the live sweep found outside the first thirty-two: the two that can
// cost Ahmed something real (an InstaPay payment and a batch of member consent requests) and the
// nine reversible ones. Each now goes through ConfirmButton, which asks once before it writes.
// The dialog for the payment names the amount and the one for the consent requests names the member;
// "are you sure" on its own is not a question about anything.
const SITES=[
 ['app/commercial-panel.tsx',"fetch('/api/platform-checkout'"],
 ['app/whatsapp-panel.tsx','requestConsentBatch()'],
 ['app/club-hub.tsx',"action:'cancel',tenant:club!.id,id:order.id"],
 ['app/logo-picker.tsx','onSave(null)'],
 ['app/commercial-panel.tsx',"send({action:'select',tenant:club.id})"],
 ['app/workspace.tsx','action:"leave"'],
 ['app/sales-panel.tsx',"action:'disconnect'"],
 ['app/sales-panel.tsx',"action:'connect',phone"],
 ['app/sales-panel.tsx',"post('/api/sales/lead'"],
 ['app/sales-panel.tsx',"post('/api/sales/settings'"],
 ['app/sales-panel.tsx',"post('/api/sales/retry'"],
];

const guarded=file=>[...read(file).matchAll(/<ConfirmButton\b[\s\S]*?<\/ConfirmButton>/g)].map(m=>m[0]);
const bare=file=>[...read(file).matchAll(/<button\b[\s\S]*?<\/button>/g)].map(m=>m[0]);

test('every one-click write asks before it writes',()=>{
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

test('the payment asks for the amount and the consent requests ask for the member',()=>{
 const pay=guarded('app/commercial-panel.tsx').find(b=>b.includes("fetch('/api/platform-checkout'"));
 assert.match(pay,/question=\{[^}]*money\(order\.expected_minor,order\.currency\)/,'the payment question does not name the amount');
 assert.match(pay,/irreversible/,'the payment does not say it cannot be undone');

 const consent=guarded('app/whatsapp-panel.tsx').find(b=>b.includes('requestConsentBatch()'));
 assert.match(consent,/question=\{[^}]*neverAsked\[0\]\?\.name/,'the consent question does not name the member');
 assert.match(consent,/حد الطلبات النهارده/,'the consent question does not say what it costs today');
});
