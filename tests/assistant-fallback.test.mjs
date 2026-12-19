/**
 * The assistant must answer with the page it is talking about, and must never
 * claim it moved the member when it did not. These checks cover the guide
 * fallback (used when the model is slow, busy or empty) and the promise check.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimsNavigation,
  guideAnswer,
  matchSection,
  sectionNamedIn,
  stripPromise,
  asksToAddMember,
} from '../app/lib/assistant-fallback.ts';

test('a plain question about adding a member finds the members screen', () => {
  assert.equal(matchSection('ازاي اضيف عضو'), 'memberConsole');
  assert.equal(matchSection('إضافة عضو جديد'), 'memberConsole');
});

test('the club WhatsApp and the revenue reports find their own screens', () => {
  assert.equal(matchSection('إزاي أربط واتساب النادي؟'), 'whatsapp');
  assert.equal(matchSection('فين تقارير الإيرادات؟'), 'reports');
  // The panel relies on these two to move the member when the model is slow or down.
  assert.equal(matchSection('عايز أشوف المتواجدين دلوقتي في النادي'), 'attendance');
  assert.equal(matchSection('فين أضيف عضو جديد؟'), 'memberConsole');
  assert.equal(matchSection('where are the revenue reports'), 'reports');
});

test('a question the guide does not cover returns no section rather than a wrong one', () => {
  assert.equal(matchSection('امتى هيخلص الشهر'), undefined);
  assert.equal(matchSection(''), undefined);
});

test('the guide answers in the member voice and names the screen it opens', () => {
  const answer = guideAnswer('ازاي اضيف عضو', 'ar');
  assert.equal(answer.section, 'memberConsole');
  assert.match(answer.reply, /الأعضاء/);
  assert.match(answer.reply, /هفتح لك/, 'the answer says the panel opens the screen itself');
  assert.ok(!answer.reply.includes('الزر'), 'the answer never points at a button to press');
  assert.ok(!answer.reply.includes('مش قادر'), 'the fallback never says it cannot answer');
});

test('with nothing in the guide, the fallback still says something usable and never a dead end', () => {
  const answer = guideAnswer('امتى هيخلص الشهر', 'ar');
  assert.equal(answer.section, undefined);
  assert.match(answer.reply, /المساعد مشغول/);
  assert.match(answer.reply, /طلبات الدعم/);
});

test('a promise to move the member is detected, including the exact sentence he saw', () => {
  const seen = 'يمكنك ربط واتساب النادي من خلال قسم رسائل النادي. سأقوم بنقلك إلى هناك الآن.';
  assert.equal(claimsNavigation(seen), true);
  assert.equal(sectionNamedIn(seen, 'ar'), 'whatsapp');
  const kept = stripPromise(seen);
  assert.equal(claimsNavigation(kept), false);
  assert.match(kept, /رسائل النادي/, 'the useful sentence survives');
});

test('an answer that only explains is left alone', () => {
  const explanation = 'من قسم الأعضاء تقدر تضيف عضو جديد. تفتح «الأعضاء» وتضغط إضافة.';
  assert.equal(claimsNavigation(explanation), false);
  assert.equal(stripPromise(explanation), explanation);
});

test('the promise sentence goes even when the section is known, because the panel waits for a tap', async () => {
  const { readFileSync } = await import('node:fs');
  const route = readFileSync(new URL('../app/api/assistant/route.ts', import.meta.url), 'utf8');
  assert.ok(!route.includes('if (!section && claimsNavigation(reply))'), 'a known section must not keep the promise sentence');
  assert.match(route, /if \(claimsNavigation\(reply\)\)/, 'every promise sentence is stripped');
});


test('a question that asks to add a member is recognised, a general one is not', () => {
  assert.equal(asksToAddMember('عايز أضيف عضو جديد'), true);
  assert.equal(asksToAddMember('Add a new member called Sara'), true);
  assert.equal(asksToAddMember('new member'), true);
  assert.equal(asksToAddMember('إزاي أجدد اشتراك عضو؟'), false);
  assert.equal(asksToAddMember('كام عضو في النادي؟'), false);
});
