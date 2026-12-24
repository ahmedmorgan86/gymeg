import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSystemPrompt} from '../app/lib/assistant.ts';

const ar = buildSystemPrompt('ar', {section: 'memberConsole', question: 'ازاي أضيف عضو؟'});
const en = buildSystemPrompt('en', {});

/**
 * The product speaks Egyptian on every screen, and the assistant answered in فصحى on the live
 * site (24 December 2026, three replies on 7bd1e6be). The prompt is the only lever on the model's
 * voice, so the rule has to be in it, in both languages, before the guide text.
 */
test('the Arabic prompt asks for Egyptian, and names the dialect it means', () => {
  assert.match(ar, /بالمصري/, 'the rule names المصري');
  assert.match(ar, /العامية المصرية/, 'the rule says which dialect');
  assert.match(ar, /مش بالفصحى/, 'the rule rules فصحى out');
  const ruleAt = ar.indexOf('بالمصري');
  const guideAt = ar.indexOf('دليل الشاشات (المعرّف');
  assert.ok(ruleAt > 0 && ruleAt < guideAt, 'the rule sits above the guide text, not after it');
});

test('the Arabic prompt shows the voice in an example, not only in a label', () => {
  assert.ok(ar.includes('مش هتقدر تضيف عضو'), 'an Egyptian example sentence is in the prompt');
});

test('an English interface still answers Arabic in Egyptian', () => {
  assert.match(en, /Egyptian colloquial/, 'the English prompt names the dialect');
  assert.match(en, /Egyptian colloquial Arabic/, 'the language rule repeats it for Arabic answers');
});

test('the language rule still follows the message, and the interface only as a fallback', () => {
  assert.match(ar, /سؤال عربي → رد بالمصري/, 'Arabic question maps to an Egyptian answer');
  assert.match(ar, /سؤال إنجليزي → رد بالإنجليزي/, 'English question still gets English');
  assert.match(ar, /لغة الواجهة/, 'the interface language is the fallback only');
});

test('the rules the prompt already carried survive the edit', () => {
  for (const rule of [
    'أجب فقط من دليل الشاشات',
    'لا تطلب أبدًا اسم عضو',
    'ممنوع تذكر أي رقم',
    'ممنوع تخترع مسارًا',
  ]) {
    assert.ok(ar.includes(rule), `still there: ${rule}`);
  }
});

// The public website assistant has its own prompt, and it asked for the opposite of the product's
// voice: "simple Modern Standard Arabic, no dialect". A visitor who wrote in Egyptian got فصحى back.
import {buildPublicSystemPrompt} from '../app/lib/public-assistant.ts';

const publicAr = buildPublicSystemPrompt('ar');
const publicEn = buildPublicSystemPrompt('en');

test('the public Arabic prompt asks for Egyptian and drops the no-dialect line', () => {
  assert.match(publicAr, /Egyptian colloquial/, 'the tail names the dialect');
  assert.match(publicAr, /never Modern Standard Arabic/, 'the tail rules فصحى out');
  assert.ok(!publicAr.includes('no dialect'), 'the old "no dialect" instruction is gone');
  assert.ok(publicAr.includes('ممكن تبدأ من غير كارت'), 'an Egyptian example sentence is in the prompt');
});

test('the public English prompt answers Arabic in Egyptian too', () => {
  assert.match(publicEn, /Egyptian colloquial Arabic/, 'rule 6 names the dialect for Arabic answers');
  assert.match(publicEn, /If in English, answer in English/, 'the English path is unchanged');
});

test('the public prompt keeps the rules it already had', () => {
  for (const rule of [
    'You have no access to any club',
    'Never invent a discount',
    'Do not state any price or figure',
    'Never invent an answer',
  ]) {
    assert.ok(publicAr.includes(rule), `still there: ${rule}`);
  }
});

test('the public prompt stays under the length cap, and the rule costs one sentence', () => {
  // The in-app prompt was already 9100 (ar) and 11826 (en) characters before this rule; the rule
  // itself adds about 200, so the cap that matters here is the public prompt's.
  for (const [name, text] of [['public ar', publicAr], ['public en', publicEn]]) {
    assert.ok(text.length < 8000, `${name} is ${text.length} characters`);
  }
  assert.ok(ar.length < 9400, `in-app ar grew to ${ar.length}`);
  assert.ok(en.length < 12200, `in-app en grew to ${en.length}`);
});
