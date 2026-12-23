import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// The whole <ConfirmButton ...>...</ConfirmButton> element that contains this action string.
const element=(src,action)=>{const i=Math.max(src.indexOf(`type:'${action}'`),src.indexOf(`action:'${action}'`));if(i<0)return null;const open=src.lastIndexOf('<ConfirmButton',i);if(open<0)return null;const close=src.indexOf('</ConfirmButton>',i);return open>src.lastIndexOf('<button',i)&&close>i?src.slice(open,close):null;};

// Group (b) of Ahmed's rule: the writes that used to happen on one click - a check-in, a check-out,
// approving an SMS. Each must now go through ConfirmButton, which asks once and names the member.
const SITES=[
 ['app/member-console.tsx','visit.add'],
 ['app/member-console.tsx','visit.exit'],
 ['app/operations.tsx','visit.exit'],
 ['app/engagement-page.tsx','engagement.sms.approve'],
];

test('every one-click write asks first, and names the member',()=>{
 for(const [file,action] of SITES){
  const src=read(file);
  assert.ok(src.includes(`type:'${action}'`)||src.includes(`action:'${action}'`),`${file}: ${action} still exists`);
  const block=element(src,action);
  assert.ok(block,`${file}: ${action} is not inside a ConfirmButton - it writes on one click`);
  assert.match(block,/question=/ ,`${file}: ${action} asks nothing`);
  assert.match(block,/onConfirm=/ ,`${file}: ${action} has no confirmed action`);
 }
});

test('the check-in question names the member and says what it does',()=>{
 const block=element(read('app/member-console.tsx'),'visit.add');
 assert.ok(block,'the check-in is inside a ConfirmButton');
 assert.match(block,/تسجيل حضور لـ\$\{m\.name\}/,'the question names the member');
 assert.match(block,/هيتحسب في حضور اليوم/,'the consequence is written out');
});

test('sending an SMS says it is irreversible',()=>{
 const block=element(read('app/engagement-page.tsx'),'engagement.sms.approve');
 assert.ok(block,'the SMS approval is inside a ConfirmButton');
 assert.match(block,/irreversible/,'an SMS that leaves the building cannot be taken back');
});
