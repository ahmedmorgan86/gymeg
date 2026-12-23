import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const element=(src,key)=>{const i=src.indexOf(key);if(i<0)return null;const open=src.lastIndexOf('<ConfirmButton',i);const close=src.indexOf('</ConfirmButton>',i);return open>src.lastIndexOf('<button',i)&&close>i?src.slice(open,close):null;};

// Group (c) of Ahmed's rule: the switches that change an account's state - starting the trial,
// opening a club with management access, ending a support session. Each asks once.
const SITES=[
 ['app/club-hub.tsx',"action:'trial.start'"],
 ['app/commercial-panel.tsx',"action:'trial.start'"],
 ['app/commercial-panel.tsx',"action:'select'"],
 ['app/commercial-panel.tsx','action:"support.stop"'],
];

test('every account switch asks before it acts',()=>{
 for(const [file,key] of SITES){
  const src=read(file);
  assert.ok(src.includes(key),`${file}: ${key} still exists`);
  const block=element(src,key);
  assert.ok(block,`${file}: ${key} is not inside a ConfirmButton - one click changes the account`);
  assert.match(block,/question=/ ,`${file}: ${key} asks nothing`);
  assert.match(block,/onConfirm=/ ,`${file}: ${key} has no confirmed action`);
 }
});

test('the trial question says it is once per account',()=>{
 for(const [file,key] of [['app/club-hub.tsx',"action:'trial.start'"],['app/commercial-panel.tsx',"action:'trial.start'"]]){
  const block=element(read(file),key);
  assert.match(block,/مرة واحدة للحساب/,'the trial is once per account and the question says so');
  assert.match(block,/irreversible/,'starting the trial cannot be taken back');
 }
});
