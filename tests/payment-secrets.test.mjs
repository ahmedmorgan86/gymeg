import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const names=['PAYMENT_INTENT_SECRET','SESSION_SECRET','AUTH_SECRET','CRON_SECRET'];
const previous=Object.fromEntries(names.map((name)=>[name,process.env[name]]));
function restore(){for(const name of names){if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];}}

test('Payment intent and gateway encryption fail closed without PAYMENT_INTENT_SECRET',async()=>{
  const {encryptGatewaySecret,decryptGatewaySecret,signPaymentIntent,verifyPaymentIntent}=await import('../app/lib/payment-gateway.ts');
  try{
    for(const name of names)delete process.env[name];
    assert.throws(()=>encryptGatewaySecret('secret'),/paymentSecretMissing/);
    assert.throws(()=>signPaymentIntent({kind:'member_subscription',owner:'o',planId:'p',amountMinor:100,currency:'EGP',provider:'paymob',reference:'r',exp:Date.now()+60000}),/paymentSecretMissing/);
    for(const shared of ['SESSION_SECRET','AUTH_SECRET','CRON_SECRET'])process.env[shared]='shared-secret-must-not-be-used';
    assert.throws(()=>encryptGatewaySecret('secret'),/paymentSecretMissing/,'shared secrets must not unlock payment crypto');
    process.env.PAYMENT_INTENT_SECRET='dedicated-payment-intent-secret';
    const encrypted=encryptGatewaySecret('club-secret');
    assert.notEqual(encrypted,'club-secret');
    assert.equal(decryptGatewaySecret(encrypted),'club-secret');
    const intent={kind:'member_subscription',owner:'o',planId:'p',amountMinor:100,currency:'EGP',provider:'paymob',reference:'r',exp:Date.now()+60000};
    assert.deepEqual(verifyPaymentIntent(signPaymentIntent(intent)),intent);
  }finally{restore();}
});

test('Payment sources contain no shared-secret fallback and cap webhook bodies by bytes',()=>{
  const gateway=readFileSync(new URL('../app/lib/payment-gateway.ts',import.meta.url),'utf8');
  const webhook=readFileSync(new URL('../app/api/payments/webhook/route.ts',import.meta.url),'utf8');
  assert.doesNotMatch(gateway,/SESSION_SECRET|AUTH_SECRET|CRON_SECRET/);
  assert.doesNotMatch(webhook,/CRON_SECRET/);
  assert.match(gateway,/process\.env\.PAYMENT_INTENT_SECRET/);
  assert.match(webhook,/PAYMOB_HMAC_SECRET \|\| process\.env\.PAYMENT_WEBHOOK_SECRET/);
  assert.match(webhook,/Buffer\.byteLength\(raw, 'utf8'\) > 65536/);
});
