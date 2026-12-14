/**
 * The assistant must give a real answer on every screen, whatever happened to the
 * model. These checks walk the whole guide — every section, every opening question
 * it offers, in both languages — and fail if any screen ends in an error line, an
 * empty reply, or a promise to open a screen the member is already on.
 *
 * They also pin the three reasons the guide answers instead of the model: a daily
 * cap, a busy free tier, and everything else. Each is said in the member's words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_SECTIONS } from '../app/lib/assistant-guide.ts';
import { SECTION_SUGGESTIONS, suggestionsFor } from '../app/lib/assistant-suggestions.ts';
import { guideAnswer } from '../app/lib/assistant-fallback.ts';
import { composeAssistantReply, guideNotice } from '../app/lib/assistant-reply.ts';

const OUT_OF_SCOPE = /مش موجود في دليل الشاشات|not in the screen guide/;
const PROMISE_AR = /هفتح لك/;
const PROMISE_EN = /Opening “/;

test('every screen answers its own opening questions with real guidance', () => {
  for (const section of GUIDE_SECTIONS) {
    for (const ar of [true, false]) {
      const chips = suggestionsFor(section.id, ar, { canManage: true, isAdmin: true });
      assert.ok(chips.length > 0, `${section.id} offers no opening question`);
      for (const question of chips) {
        const answer = composeAssistantReply({
          message: question,
          section: section.id,
          lang: ar ? 'ar' : 'en',
          model: null,
        });
        const label = `${section.id} ${ar ? 'ar' : 'en'}: ${question}`;
        assert.equal(answer.source, 'guide');
        assert.ok(answer.reply.trim().length > 20, `${label} got an empty answer`);
        assert.doesNotMatch(answer.reply, OUT_OF_SCOPE, `${label} fell through to the out-of-scope line`);
        // A chip either answers for the screen it sits on, or takes the member to the
        // screen the question is really about (the overview's “get me to attendance”).
        const target = GUIDE_SECTIONS.find((s) => s.id === answer.section);
        assert.ok(target, `${label} points at no screen`);
        assert.ok(
          answer.reply.includes(ar ? target.doesAr : target.doesEn),
          `${label} does not describe the screen it points at`
        );
        if (answer.section === section.id) {
          assert.match(answer.reply, ar ? /اللي تقدر تعمله هنا/ : /What you can do here/, `${label} does not say what can be done here`);
        }
      }
    }
  }
});

test('no opening question on a screen quietly sends the member to a different one', () => {
  const moved = [];
  for (const section of GUIDE_SECTIONS) {
    for (const question of suggestionsFor(section.id, true, { canManage: true, isAdmin: true })) {
      const target = guideAnswer(question, 'ar', section.id).section;
      if (target && target !== section.id) moved.push(`${section.id} → ${target}: ${question}`);
    }
  }
  // The only deliberate move is the overview's shortcut to attendance.
  assert.deepEqual(moved, ['overview → attendance: إزاي أفتح شاشة الحضور؟']);
});

test('a screen already open is never promised to open', () => {
  for (const section of GUIDE_SECTIONS) {
    for (const question of suggestionsFor(section.id, true, { canManage: true, isAdmin: true })) {
      // The one chip that deliberately points at another screen may say it opens it.
      if (guideAnswer(question, 'ar', section.id).section !== section.id) continue;
      const ar = guideAnswer(question, 'ar', section.id);
      assert.doesNotMatch(ar.reply, PROMISE_AR, `${section.id}: “${question}” promises to open the screen it is on`);
      assert.match(ar.reply, /اللي تقدر تعمله هنا/, `${section.id}: the answer says what can be done here`);
      const en = guideAnswer(question, 'en', section.id);
      assert.doesNotMatch(en.reply, PROMISE_EN, `${section.id} (en) promises to open the screen it is on`);
      assert.match(en.reply, /What you can do here/);
    }
  }
});

test('a question about another screen still says it opens it', () => {
  const answer = guideAnswer('ازاي اربط واتساب النادي', 'ar', 'attendance');
  assert.equal(answer.section, 'whatsapp');
  assert.match(answer.reply, /هفتح لك «رسائل النادي»/);
});

test('a question the guide does not cover answers for the screen the member is on', () => {
  const answer = composeAssistantReply({ message: 'امتى هيخلص الشهر', section: 'reports', lang: 'ar', model: null });
  assert.equal(answer.source, 'guide');
  const reports = GUIDE_SECTIONS.find((s) => s.id === 'reports');
  assert.ok(answer.reply.includes(reports.doesAr), 'the screen guide still helps with the screen in front of them');
  assert.match(answer.reply, /اللي تقدر تعمله هنا/);
  assert.doesNotMatch(answer.reply, /مش قادر/);
});

test('with no screen at all, an out-of-scope question says so and points at support', () => {
  const answer = composeAssistantReply({ message: 'امتى هيخلص الشهر', lang: 'ar', model: null });
  assert.equal(answer.source, 'guide');
  assert.equal(answer.section, undefined);
  assert.match(answer.reply, /دليل الشاشات/);
  assert.match(answer.reply, /طلبات الدعم/);
  assert.doesNotMatch(answer.reply, /مش قادر/);
});

test('a model answer that promises a move keeps the destination and loses the promise', () => {
  const answer = composeAssistantReply({
    message: 'فين تقارير الإيرادات؟',
    section: 'overview',
    lang: 'ar',
    model: { ok: true, reply: 'التقارير في قسم التقارير. سأنقلك إلى هناك الآن.' },
  });
  assert.equal(answer.source, 'model');
  assert.equal(answer.section, 'reports');
  assert.doesNotMatch(answer.reply, /سأنقلك/);
  assert.match(answer.reply, /التقارير/);
});

test('the screen named in the question wins over the model’s guess', () => {
  const answer = composeAssistantReply({
    message: 'عايز أشوف المتواجدين دلوقتي في النادي',
    section: 'overview',
    lang: 'ar',
    model: { ok: true, reply: 'الحضور بيظهر في الشاشة.', section: 'reports' },
  });
  assert.equal(answer.section, 'attendance');
});

test('a cap and a busy model are said in different words, and both still answer', () => {
  for (const reason of ['cap', 'busy']) {
    const answer = composeAssistantReply({
      message: 'ازاي اضيف عضو',
      section: 'memberConsole',
      lang: 'ar',
      model: null,
      guideReason: reason,
    });
    assert.equal(answer.source, 'guide');
    assert.ok(answer.notice, `${reason} must be explained`);
    assert.equal(answer.notice, guideNotice(reason, 'ar'));
    assert.ok(answer.reply.includes(GUIDE_SECTIONS.find((s) => s.id === 'memberConsole').doesAr));
  }
  assert.notEqual(guideNotice('cap', 'ar'), guideNotice('busy', 'ar'), 'the two reasons must not read the same');
  assert.match(guideNotice('cap', 'ar'), /خلصت/);
  assert.match(guideNotice('busy', 'ar'), /مشغول/);
  assert.equal(guideNotice('unavailable', 'ar'), undefined, 'an upstream fault needs no notice of its own');
});

test('an empty model reply is the guide’s turn, never an empty bubble', () => {
  const answer = composeAssistantReply({
    message: 'ازاي اضيف عضو',
    section: 'memberConsole',
    lang: 'ar',
    model: { ok: false, reason: 'empty' },
  });
  assert.equal(answer.source, 'guide');
  assert.ok(answer.reply.length > 20);
});

test('every section has its own opening questions, not the general fallback', () => {
  const general = new Set(['إزاي أضيف عضو؟', 'فين تقارير الإيرادات؟', 'إزاي أربط واتساب النادي؟']);
  for (const section of GUIDE_SECTIONS) {
    const own = SECTION_SUGGESTIONS[section.id];
    assert.ok(own && own.length >= 2, `${section.id} has no questions of its own`);
    assert.ok(
      own.some((q) => !general.has(q.ar)),
      `${section.id} only repeats the general questions`
    );
  }
});
