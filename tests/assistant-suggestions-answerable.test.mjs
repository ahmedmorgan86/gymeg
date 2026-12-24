/**
 * A chip the panel offers is a promise: the guide can answer it.
 *
 * The assistant panel shows opening questions per section (assistant-suggestions.ts) and, when the
 * model is busy or over quota, answers from the screen guide. A chip whose question the guide has no
 * entry for is the product offering something it cannot do: the member taps the first thing on the
 * panel and is told the assistant is busy and the question is not in the guide (24 Dec review, on
 * the members screen). This locks the pairing for every chip in every section, in both languages,
 * so a chip cannot be added or reworded without its answer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTION_SUGGESTIONS } from '../app/lib/assistant-suggestions.ts';
import { guideAnswer } from '../app/lib/assistant-fallback.ts';
import { guideFor } from '../app/lib/assistant-guide.ts';

const ANSWERED_AR = 'أفتح لك';
const ANSWERED_EN = 'Opening';

test('every section that offers chips has a guide entry', () => {
  const orphans = Object.keys(SECTION_SUGGESTIONS).filter((section) => !guideFor(section));
  assert.deepEqual(orphans, [], `sections with chips but no guide entry: ${orphans.join(', ')}`);
});

test('every chip is answered by the guide of its own section, in both languages', () => {
  const unanswered = [];
  for (const [section, chips] of Object.entries(SECTION_SUGGESTIONS)) {
    for (const chip of chips) {
      const ar = guideAnswer(chip.ar, 'ar', section).reply;
      const en = guideAnswer(chip.en, 'en', section).reply;
      if (!ar.includes(ANSWERED_AR)) unanswered.push(`${section} (ar): ${chip.ar} -> ${ar}`);
      if (!en.includes(ANSWERED_EN)) unanswered.push(`${section} (en): ${chip.en} -> ${en}`);
    }
  }
  assert.deepEqual(unanswered, [], `chips the guide cannot answer:\n${unanswered.join('\n')}`);
});

test('an answer always names a screen the console can open', () => {
  // A chip may legitimately be answered by a neighbouring screen: «إزاي أروح للحضور بسرعة؟» sits on
  // the overview and is answered by attendance, which is the screen it asks about. What must never
  // happen is an answer with no screen behind it.
  for (const [section, chips] of Object.entries(SECTION_SUGGESTIONS)) {
    for (const chip of chips) {
      for (const [lang, question] of [['ar', chip.ar], ['en', chip.en]]) {
        const answered = guideAnswer(question, lang, section);
        assert.ok(answered.section, `no screen for ${section} (${lang}): ${question}`);
        assert.ok(guideFor(answered.section), `unknown screen ${answered.section} for ${question}`);
      }
    }
  }
});
