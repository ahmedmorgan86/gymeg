// 23 December 2026: three English strings sat inside Arabic sentences in the panel: the product
// name "SMS Gateway (APK)", the toggle "Start on boot", and the audio cue "Alert Chime". A
// reader who does not read English hit a word they cannot resolve in the middle of a sentence.
// The Arabic half of a pair now carries Arabic, and the English half keeps the English.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const FILES = ['app/engagement-page.tsx', 'app/sms-settings-card.tsx', 'app/announcements.tsx'];
// The three the audit named. Latin that names a control the reader has to find on another
// app's screen ("Play Protect", "Cloud server") stays as it is: renaming it would break the
// match the sentence is asking for.
const NAMED = ['SMS Gateway', 'Start on boot', 'Alert Chime'];

const arabicHalves = (source) => {
  const found = [];
  const pair = /t\(\s*(['`])([\s\S]*?)\1\s*,\s*(['`])[\s\S]*?\3\s*\)/g;
  for (const m of source.matchAll(pair)) if (/[\u0600-\u06FF]/.test(m[2])) found.push(m[2]);
  return found;
};

test('the three named English strings are out of every Arabic sentence', () => {
  const offences = [];
  for (const file of FILES) {
    for (const text of arabicHalves(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))) {
      for (const term of NAMED) if (text.includes(term)) offences.push(`${file}: «${term}» in ${text.slice(0, 70)}`);
    }
  }
  assert.deepEqual(offences, []);
});

test('the three strings the audit named are Arabic now', () => {
  const engagement = readFileSync(new URL('../app/engagement-page.tsx', import.meta.url), 'utf8');
  const announcements = readFileSync(new URL('../app/announcements.tsx', import.meta.url), 'utf8');
  assert.match(engagement, /في التطبيق فعّل «التشغيل عند بدء الهاتف»\./, 'the boot toggle is named in Arabic');
  assert.match(engagement, /تجهيز هاتف النادي لإرسال SMS مجانًا \(بوابة الرسائل\)/, 'the gateway is named in Arabic');
  assert.match(engagement, /تحميل بوابة الرسائل \(APK\)/, 'and so is its download');
  assert.match(announcements, /نغمة تنبيه البداية/, 'the chime is named in Arabic');
  assert.match(announcements, /نغمة التنبيه ➔ النداء الصوتي ➔ نغمة التنبيه/, 'and in the sequence line');
  assert.doesNotMatch(engagement, /Start on boot'\)/, 'the English toggle name is out of the Arabic half');
});
