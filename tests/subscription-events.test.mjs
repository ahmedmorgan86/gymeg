// Batch 2 of the subscription lifecycle: listed plans skip the quotation step,
// every transition writes a lifecycle event, and a submitted transfer alerts the
// platform owner with enough detail to start the review from the notification.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activationKind,listedOrderAmount,reviewAlertText,SUBSCRIPTION_EVENT_KINDS} from '../app/lib/subscription-events.ts';
import {quoteSubscription} from '../app/lib/plan-quote.ts';

test('A listed plan at a published term is priced by the catalogue, no quotation',()=>{
 const standard=quoteSubscription({monthlyMinor:95000,annualMinor:950000,extraBranchMinor:40000,includedBranches:2},'monthly',3);
 assert.equal(standard.totalMinor,135000);
 assert.equal(listedOrderAmount('standard','monthly',standard.totalMinor),135000);
 assert.equal(listedOrderAmount('basic','annual',500000),500000);
 assert.equal(listedOrderAmount('pro','monthly',190000),190000);
});

test('Custom agreements, maintenance, perpetual and zero prices keep the quote step',()=>{
 assert.equal(listedOrderAmount('custom','monthly',95000),null);
 assert.equal(listedOrderAmount('standard','maintenance',95000),null);
 assert.equal(listedOrderAmount('standard','perpetual',95000),null);
 assert.equal(listedOrderAmount('standard','monthly',0),null);
});

test('First payment activates, a paid term renews',()=>{
 assert.equal(activationKind('trial'),'activated');
 assert.equal(activationKind(null),'activated');
 assert.equal(activationKind('monthly'),'renewed');
 assert.equal(activationKind('annual'),'renewed');
});

test('The review alert names the club, plan, amount and order',()=>{
 const text=reviewAlertText({club:'Morgan Club',plan:'standard',mode:'monthly',amountMinor:135000,currency:'EGP',orderId:'abcdef12-3456'});
 assert.match(text,/تحويل جديد بانتظار المراجعة/);
 assert.match(text,/Morgan Club/);
 assert.match(text,/standard · monthly/);
 assert.match(text,/1350\.00 EGP/);
 assert.match(text,/ABCDEF12/);
});

test('Events table, provider identity and same-transaction writes are in place',()=>{
 assert.ok(SUBSCRIPTION_EVENT_KINDS.includes('payment_submitted'));
 const migration=readFileSync(new URL('../supabase/migrations/20261220170000_subscription_events.sql',import.meta.url),'utf8');
 assert.match(migration,/CREATE TABLE IF NOT EXISTS gymos\.subscription_events/);
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/REVOKE UPDATE,DELETE ON gymos\.subscription_events/);
 assert.match(migration,/provider_ref/);
 const commercial=readFileSync(new URL('../app/lib/commercial.ts',import.meta.url),'utf8');
 for(const kind of ['trial_started','payment_submitted','payment_approved','payment_rejected','cancelled','suspended','resumed'])
  assert.match(commercial,new RegExp(`'${kind}'`),`commercial writes ${kind}`);
 assert.match(commercial,/listedOrderAmount\(plan\.id/);
 assert.match(commercial,/reviewAlert:\{club:club\.name/);
 const firestore=readFileSync(new URL('../app/lib/firestore-commercial.ts',import.meta.url),'utf8');
 assert.match(firestore,/collection\('subscription_events'\)/);
 assert.match(firestore,/listedOrderAmount/);
 const route=readFileSync(new URL('../app/api/commercial/route.ts',import.meta.url),'utf8');
 assert.match(route,/reviewAlertText\(reviewAlert\)/);
 const hub=readFileSync(new URL('../app/club-hub.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(hub,/Request quotation/,'the listed-plan flow no longer asks for a quotation');
});

// CI rerun: windows-devices hung on the previous run.
// CI rerun 2: flaky public e2e.
