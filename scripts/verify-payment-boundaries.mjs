import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {signPaymentIntent,verifyPaymentIntent,verifyWebhookSignature,verifyPaymobHmac512} from '../app/lib/payment-gateway.ts';

const ephemeral=process.argv.includes('--ephemeral');
if(ephemeral){
  process.env.PAYMENT_INTENT_SECRET=randomBytes(32).toString('hex');
  process.env.PAYMENT_WEBHOOK_SECRET=randomBytes(32).toString('hex');
}
assert.ok(process.env.PAYMENT_INTENT_SECRET,'PAYMENT_INTENT_SECRET is required (or use --ephemeral)');
assert.ok(process.env.PAYMENT_WEBHOOK_SECRET,'PAYMENT_WEBHOOK_SECRET is required (or use --ephemeral)');

const intent={
  kind:'member_subscription',owner:'qa-owner',tenantId:'qa-club',memberId:'qa-member',branch:'main',
  planId:'qa-plan',orderId:'qa-order',mode:'test',amountMinor:1000,currency:'EGP',provider:'paymob',
  reference:'QA-'+randomBytes(4).toString('hex'),exp:Date.now()+60_000,
};
const token=signPaymentIntent(intent);
assert.deepEqual(verifyPaymentIntent(token),intent);
const [payload,sig]=token.split('.');
const tampered=`${payload}.${sig.slice(0,-1)}${sig.at(-1)==='a'?'b':'a'}`;
assert.equal(verifyPaymentIntent(tampered),null);
console.log('PASS signed intent verifies and tampering fails');

const raw=JSON.stringify({event:'transaction',order:{id:'qa-order'}});
const webhookSecret=process.env.PAYMENT_WEBHOOK_SECRET;
const header=createHmac('sha256',webhookSecret).update(raw).digest('hex');
assert.equal(verifyWebhookSignature(raw,header,webhookSecret),true);
assert.equal(verifyWebhookSignature(raw,header,'wrong-secret'),false);
assert.equal(verifyWebhookSignature(raw,null,webhookSecret),false);
console.log('PASS webhook HMAC accepts only the dedicated secret');

const callback={
  amount_cents:'1000',created_at:'2026-11-29 12:00:00',currency:'EGP',error_occured:false,
  has_parent_transaction:false,id:1,integration_id:2,is_3d_secure:false,is_auth:true,is_capture:true,
  is_refunded:false,is_standalone_payment:true,is_voided:false,
  order:{id:'qa-order'},owner:'qa-owner',pending:false,
  source_data:{pan:'****',sub_type:'card',type:'card'},success:true,
};
const str=(v)=>v===null||v===undefined?'':String(v);
const source=[
  callback.amount_cents,callback.created_at,callback.currency,callback.error_occured,
  callback.has_parent_transaction,callback.id,callback.integration_id,callback.is_3d_secure,
  callback.is_auth,callback.is_capture,callback.is_refunded,callback.is_standalone_payment,
  callback.is_voided,callback.order.id,callback.owner,callback.pending,
  callback.source_data.pan,callback.source_data.sub_type,callback.source_data.type,callback.success,
].map(str).join('');
const paymobHmac=createHmac('sha512',webhookSecret).update(source).digest('hex');
assert.equal(verifyPaymobHmac512(callback,paymobHmac,webhookSecret),true);
assert.equal(verifyPaymobHmac512(callback,'0'.repeat(128),webhookSecret),false);
console.log('PASS Paymob callback HMAC accepts only the dedicated secret');

console.log(ephemeral?'Local boundary crypto passed with ephemeral secrets':'Local boundary crypto passed with configured secrets');
console.log('Live provider sandbox acceptance is still UNVERIFIED and needs real credentials');
