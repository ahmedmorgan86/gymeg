import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateEnvironment} from '../app/lib/env-boundaries.ts';

test('Payment flags require dedicated secrets and reject shared-secret reuse',()=>{
  const base={GYMOS_PAYMENTS:'1',PAYMENT_INTENT_SECRET:'intent',PAYMOB_HMAC_SECRET:'webhook'};
  assert.deepEqual(validateEnvironment(base).errors,[]);
  assert.match(validateEnvironment({...base,PAYMENT_INTENT_SECRET:undefined}).errors.join(' '),/PAYMENT_INTENT_SECRET/);
  assert.match(validateEnvironment({...base,PAYMOB_HMAC_SECRET:undefined,PAYMENT_WEBHOOK_SECRET:undefined}).errors.join(' '),/WEBHOOK/i);
  assert.match(validateEnvironment({...base,CRON_SECRET:'intent'}).errors.join(' '),/CRON_SECRET/);
  assert.match(validateEnvironment({...base,SESSION_SECRET:'webhook'}).errors.join(' '),/SESSION_SECRET/);
});

test('Platform owner binding is optional but must be a canonical UUID when present',()=>{
  assert.deepEqual(validateEnvironment({}).errors,[]);
  assert.match(validateEnvironment({GYMOS_PLATFORM_OWNER_ACCOUNT_ID:'not-a-uuid'}).errors.join(' '),/canonical UUID/);
  assert.deepEqual(validateEnvironment({GYMOS_PLATFORM_OWNER_ACCOUNT_ID:'fbf6cf7d-0c30-487e-93b7-a2b772e524c8'}).errors,[]);
});

test('Trusted origins accept only HTTPS entries',()=>{
  assert.deepEqual(validateEnvironment({GYMEG_TRUSTED_ORIGINS:'https://gymeg.vercel.app'}).errors,[]);
  assert.match(validateEnvironment({GYMEG_TRUSTED_ORIGINS:'http://gymeg.vercel.app'}).errors.join(' '),/HTTPS/);
});
