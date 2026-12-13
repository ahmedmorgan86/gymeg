import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const assistant = readFileSync(new URL('../app/lib/assistant.ts', import.meta.url), 'utf8');
const memberApp = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

// A member asked how to renew and the assistant answered "renew from the payments screen". No such
// path exists: the member app has no checkout and no renewal, so the answer sent them somewhere
// that cannot do it. The prompt now forbids naming anything the guide does not contain.
test('the assistant may not name a screen or step the guide does not contain', () => {
  assert.match(assistant, /ممنوع تخترع مسارًا/, 'the Arabic rule forbids inventing a path');
  assert.match(assistant, /Inventing a path is forbidden/, 'the English rule forbids inventing a path');
  assert.match(assistant, /التجديد وتغيير الباقة وإيقاف الاشتراك تتم في استقبال النادي/, 'renewal is placed at reception, in Arabic');
  assert.match(assistant, /Renewal, plan changes and cancellation happen at the club reception/, 'renewal is placed at reception, in English');
});

test('the member app really has no self-service renewal, which is why the rule exists', () => {
  assert.doesNotMatch(memberApp, /member-checkout/, 'no checkout call in the member app');
  assert.doesNotMatch(memberApp, /تجديد/, 'no renewal wording in the member app');
});
