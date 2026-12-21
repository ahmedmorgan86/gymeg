import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loginCode,loginMessage} from '../app/lib/login-errors.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const workspace=read('app/workspace.tsx');
const memberApp=read('app/member/member-app.tsx');
const smsRoute=read('app/api/sms-dispatch/route.ts');
const registerRoute=read('app/api/register/route.ts');
const androidStrings=read('android-management/res/values/strings.xml');
const androidShell=read('android-management/src/com/gymos/management/MainActivity.java');

// ---- A4: register keeps `connection`; only the sentence changes -------------------------------

test('A4: the register code is still connection, and the sentence says no account was created', () => {
  assert.equal(loginCode({status:503}),'connection');
  assert.match(registerRoute,/error: 'connection'/);
  assert.match(loginMessage('connection',false),/no account was created/i);
  assert.match(loginMessage('connection',true),/ولسه ماتعملش حساب/);
  assert.doesNotMatch(loginMessage('connection',false),/Check your connection/,'the old sentence told a calm user they had a connection problem');
  assert.doesNotMatch(loginMessage('connection',false),/\[connection\]/);
});

// ---- A5: a 503 is never rendered as a wrong PIN or a wrong password ---------------------------

test('A5: a 503 at member PIN sign-in says sign-in is unavailable, not a wrong PIN', () => {
  assert.match(memberApp,/r\.status===503\|\|d\.error==='unavailable'\?t\('الدخول مش متاح دلوقتي/);
  assert.match(memberApp,/Sign-in is unavailable right now\. Your PIN was not rejected or changed\./);
  const signIn=memberApp.slice(memberApp.indexOf('async function phoneSignIn'),memberApp.indexOf('async function signOut'));
  const unavailable=signIn.indexOf("r.status===503||d.error==='unavailable'");
  const wrongPin=signIn.indexOf("Check your mobile number, PIN and membership status.");
  assert.ok(unavailable>0&&wrongPin>0&&unavailable<wrongPin,'the outage branch is tested before the wrong-PIN sentence');
});

test('A5: the member app load keeps the 503 sentence and never prints a raw failure', () => {
  assert.match(memberApp,/r\.status===503\?t\('بيانات الحساب غير متاحة مؤقتًا/);
  assert.doesNotMatch(memberApp,/setLoginMessage\((e|error|err)\b/,'a raw error object never reaches the screen');
  assert.doesNotMatch(memberApp,/setMessage\(String\(/);
});

test('A5: a dispatch that provably never left says nothing was sent; an unknown outcome still says unknown', () => {
  assert.match(workspace,/result\.nothingSent===true\?t\('الخدمة مش متاحة\. الرسالة ماتبعتتش/);
  assert.match(workspace,/Service unavailable\. The message was not sent; try again in a moment\./);
  assert.match(workspace,/Service unavailable\. Check the message status before any further action\./);
  assert.match(smsRoute,/nothingSent:!dispatched/,'the route says which of the two it is');
  assert.match(smsRoute,/dispatched=true; \/\/ from here on the provider may have the message/);
});

test('A5: a failed CSV export says nothing was exported instead of failing silently', () => {
  assert.match(workspace,/async function exportCsv\(kind:"members"\|"payments"\)\{try\{/);
  assert.match(workspace,/Nothing was exported — no file was downloaded\. Try again in a moment\./);
  assert.match(workspace,/التصدير ماحصلش — مفيش ملف اتحمّل/);
});

test('A5: the Android shell sentence is a string resource, and it no longer blames the user', () => {
  assert.match(androidStrings,/<string name="service_unavailable">/);
  assert.match(androidStrings,/الخدمة مش متاحة دلوقتي/);
  assert.match(androidStrings,/the service is unavailable right now/i);
  assert.match(androidShell,/title\.setText\(getString\(R\.string\.service_unavailable\)\)/);
  assert.doesNotMatch(androidShell,/Check connection and account access/,'the shell no longer tells a signed-in manager to check their account');
  assert.doesNotMatch(androidShell,/setText\("تعذر/,'the sentence lives in the resource, not in the Java');
});
