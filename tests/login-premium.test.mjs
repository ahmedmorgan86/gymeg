import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const tsx=readFileSync(new URL('../app/sign-in/login.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/sign-in/login.module.css',import.meta.url),'utf8');
test('login hero: normal headline, no english slogans in arabic',()=>{
 assert.ok(tsx.includes('كل ناديك في شاشة واحدة'));
 assert.ok(!tsx.includes('غرفة تحكم ناديك'));
 assert.ok(!tsx.includes('GYMEG FITNESS'));assert.ok(!tsx.includes('TRAIN · GROW'));
 assert.ok(!tsx.includes('YOUR GYM. ONE SYSTEM'));
});
test('login visual large uncropped, phone inside panel',()=>{
 assert.match(css,/\.heroShots \.heroShot\{[^}]*object-fit:contain/);
 assert.match(css,/\.heroPhone\{[^}]*bottom:52px/);
 assert.ok(tsx.includes('width={1512}'));
});
test('mobile form first, hero hidden',()=>{
 assert.ok(css.includes('.hero{display:none}'));
});
test('auth logic preserved',()=>{
 assert.ok(tsx.includes('authClient.signIn.email'));assert.ok(tsx.includes('allowRegistration'));
 assert.ok(tsx.includes('PhoneLogin'));assert.ok(tsx.includes('StaffBiometricSignIn'));
});
