import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {actionReason} from '../app/lib/action-reasons.ts';
import {outstanding} from '../app/lib/extensions.ts';

// The money form's silent refusal (22 December 2026): a payment larger than the package was refused by the
// server and the screen said nothing at all - no message, no subscription, no invoice, and the form kept its
// values. Three amounts, one rule: every one of them tells the person what happened.
const now='2026-12-22T09:00:00Z',day='2026-12-22';
const op=(s,type,fields={})=>applyOperation(s,{branch:'main',type,...fields},now,'QA Overpay',randomUUID);
function club(){let s=op(emptyState(),'member.save',{name:'QA Overpay Test',phone:'01000000099',joined:day,expires:day,awaitingSubscription:true});s=op(s,'plan.save',{name:'Monthly 500',days:30,visits:null,minor:50000});return s;}
const assign=(s,paid)=>op(s,'plan.assign',{id:s.members[0].id,plan:s.plans[0].id,start:day,due:day,paid,method:'cash',startMode:'replaceCurrent',confirmReplace:true});

test('paying more than the package is refused by name, and nothing is written',()=>{
  const s=club();
  assert.throws(()=>assign(s,70000),/paidExceeds/);
  const after=s;
  assert.equal(after.invoices.length,0,'no invoice');
  assert.equal(after.payments.length,0,'no payment');
  assert.equal(after.members[0].awaitingSubscription,true,'the member is still not subscribed');
});

test('paying the price exactly still goes through and settles the invoice',()=>{
  const s=assign(club(),50000);
  assert.equal(s.invoices.length,1);
  assert.equal(outstanding(s,s.invoices[0]),0);
  assert.equal(s.payments.length,1);
  assert.equal(s.payments[0].minor,50000);
  assert.equal(s.members[0].awaitingSubscription,false);
  assert.equal(s.members[0].membershipPeriods.length,1);
});

test('paying less than the price goes through and leaves the rest owed',()=>{
  const s=assign(club(),20000);
  assert.equal(s.invoices.length,1);
  assert.equal(outstanding(s,s.invoices[0]),30000);
  assert.equal(s.payments[0].minor,20000);
  assert.equal(s.members[0].awaitingSubscription,false);
});

test('paying nothing goes through: the whole price is owed, no payment row',()=>{
  const s=assign(club(),0);
  assert.equal(s.invoices.length,1);
  assert.equal(outstanding(s,s.invoices[0]),50000);
  assert.equal(s.payments.length,0);
  assert.equal(s.members[0].awaitingSubscription,false);
});

test('the refusal has its own sentence in both languages, not the generic one',()=>{
  const en=actionReason({message:'paidExceeds'},false).text;
  const ar=actionReason({message:'paidExceeds'},true).text;
  assert.match(en,/package price/i);
  assert.match(ar,/سعر الباقة/);
  assert.doesNotMatch(en,/did not go through/i);
  assert.equal(actionReason({message:'paidExceeds'},false).retry,false);
});

test('the money form validates the amount before the confirmation dialog opens',()=>{
  // The wiring itself, because the form is a client component: the field error exists, the dialog is skipped
  // on an amount above the package price, and a refused mutation leaves a visible line on the form.
  const source=readFileSync(new URL('../app/operations.tsx',import.meta.url),'utf8');
  assert.match(source,/const \[paidError,setPaidError\]/);
  assert.match(source,/paidMinor>plan\.minor/);
  assert.match(source,/if\(chosenPlan&&typedPaid>chosenPlan\.minor\)\{/);
  assert.match(source,/لم يُحفظ التغيير/);
  const workspace=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');
  assert.match(workspace,/paidExceeds:t\(/,'the toast names the real reason');
});
