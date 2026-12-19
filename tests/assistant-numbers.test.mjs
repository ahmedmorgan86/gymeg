// The user's rule, 2026-12-17: use AI where ambiguity exists, deterministic code where certainty is
// required. The in-app assistant has one function (openSection) and no data function, so any figure in
// its answer is the model's own arithmetic. These tests hold the guard that replaces such an answer, and
// hold it failing closed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SAFE_FIGURE_REPLY, guardFigureReply, statesFigure} from '../app/lib/assistant-numbers.ts';

const route = readFileSync(new URL('../app/api/assistant/route.ts', import.meta.url), 'utf8');
const prompt = readFileSync(new URL('../app/lib/assistant.ts', import.meta.url), 'utf8');

test('a figure is any digit, Latin or Arabic-Indic', () => {
  assert.equal(statesFigure('سعر الباقة 300 جنيه'), true);
  assert.equal(statesFigure('It costs 1,500 EGP'), true);
  assert.equal(statesFigure('المبلغ ٣٠٠'), true);
  assert.equal(statesFigure('افتح شاشة الاشتراكات من القائمة'), false);
});

test('the safe lines state no figure themselves', () => {
  assert.equal(statesFigure(SAFE_FIGURE_REPLY.ar), false);
  assert.equal(statesFigure(SAFE_FIGURE_REPLY.en), false);
});

test('an answer without a figure passes through untouched', () => {
  const guarded = guardFigureReply({
    reply: 'افتح شاشة الاشتراكات من القائمة الجانبية.',
    lang: 'ar',
    guideReply: () => {
      throw new Error('the guide must not be asked when the answer is clean');
    },
  });
  assert.deepEqual(guarded, {reply: 'افتح شاشة الاشتراكات من القائمة الجانبية.', replaced: false, failed: false});
});

test('an answer that states a figure is replaced by the guide answer and its section', () => {
  const guarded = guardFigureReply({
    reply: 'الاشتراك بيتجدد كل 30 يوم.',
    lang: 'ar',
    guideReply: () => ({reply: 'تجديد الاشتراك من شاشة العمليات.', section: 'operations'}),
  });
  assert.equal(guarded.reply, 'تجديد الاشتراك من شاشة العمليات.');
  assert.equal(guarded.replaced, true);
  assert.equal(guarded.failed, false);
  assert.equal(guarded.section, 'operations');
});

test('when the guide answer also states a figure, the safe line is used', () => {
  const guarded = guardFigureReply({
    reply: 'المتأخرات 250 جنيه.',
    lang: 'ar',
    guideReply: () => ({reply: 'المتأخرات تظهر في شاشة العمليات برقم 250.'}),
  });
  assert.equal(guarded.reply, SAFE_FIGURE_REPLY.ar);
  assert.equal(guarded.replaced, true);
  assert.equal(guarded.failed, true);
});

test('the guard fails closed when the guide throws', () => {
  const guarded = guardFigureReply({
    reply: 'الباقة بـ 500 جنيه.',
    lang: 'en',
    guideReply: () => {
      throw new Error('guide exploded');
    },
  });
  assert.equal(guarded.reply, SAFE_FIGURE_REPLY.en);
  assert.equal(guarded.failed, true);
});

test('the guard fails closed when the guide has nothing to say', () => {
  for (const empty of [null, undefined, {reply: ''}]) {
    const guarded = guardFigureReply({reply: '500', lang: 'en', guideReply: () => empty});
    assert.equal(guarded.reply, SAFE_FIGURE_REPLY.en);
    assert.equal(guarded.failed, true);
  }
});

test('the route runs the guard before it answers', () => {
  assert.match(route, /import \{ guardFigureReply \} from '\.\.\/\.\.\/lib\/assistant-numbers'/);
  const guardAt = route.indexOf('guardFigureReply({');
  const answerAt = route.indexOf('reply: replaceSectionIds(reply, lang),');
  assert.ok(guardAt > 0, 'the route never runs the figure guard');
  assert.ok(answerAt > guardAt, 'the answer is built before the figure guard runs');
});

test('both prompts forbid stating a number', () => {
  assert.match(prompt, /ممنوع تذكر أي رقم/);
  assert.match(prompt, /Never state a number of any kind/);
});
