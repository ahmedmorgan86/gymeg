import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SECTION_SUGGESTIONS, GENERAL_SUGGESTIONS, suggestionsFor} from '../app/lib/assistant-suggestions.ts';

// The defect this guards (#400, 2026-12-10): the assistant offered the same three global
// questions wherever the person stood, so a receptionist on the attendance screen was
// offered "how do I connect the club WhatsApp", and nothing kept an owner-only question off
// a screen the signed-in role cannot act on. The chips now follow the screen and drop what
// the role cannot do. The mutations that make this file red: dropping the permission filter
// (the receptionist gets the owner's chips) and reading the global list for every screen
// (every screen answers the same three questions again).
const reception = {canManage: false, isAdmin: false};
const manager = {canManage: true, isAdmin: false};
const owner = {canManage: true, isAdmin: true};

test('a screen with its own list answers with that screen, not the global three', () => {
  const attendance = suggestionsFor('attendance', false, reception);
  assert.ok(attendance.length > 0);
  for (const question of GENERAL_SUGGESTIONS.map((s) => s.en)) {
    assert.ok(!attendance.includes(question), `the global question "${question}" still shows on attendance`);
  }
  const cards = suggestionsFor('cards', false, reception);
  assert.notDeepEqual(attendance, cards, 'two different screens answer with the same questions');
});

test('a receptionist is never offered a question that needs management or admin', () => {
  const manageOnly = SECTION_SUGGESTIONS.coaches.filter((s) => s.needs === 'manage').map((s) => s.en);
  assert.ok(manageOnly.length > 0, 'the fixture assumes coaches has manager-only questions');
  const offered = suggestionsFor('coaches', false, reception);
  for (const question of manageOnly) assert.ok(!offered.includes(question), `a receptionist was offered "${question}"`);
  // Nothing of its own survives, so the screen falls back to the general list rather than
  // showing an empty panel.
  assert.deepEqual(offered, GENERAL_SUGGESTIONS.map((s) => s.en).slice(0, 4));
});

test('a manager gets the manager-only questions and an owner also gets the admin ones', () => {
  const manageOnly = SECTION_SUGGESTIONS.coaches.filter((s) => s.needs === 'manage').map((s) => s.en);
  for (const question of manageOnly) assert.ok(suggestionsFor('coaches', false, manager).includes(question), `a manager was not offered "${question}"`);

  const adminOnly = SECTION_SUGGESTIONS.import.filter((s) => s.needs === 'admin').map((s) => s.en);
  assert.ok(adminOnly.length > 0, 'the fixture assumes the import screen has owner-only questions');
  for (const question of adminOnly) {
    assert.ok(!suggestionsFor('import', false, manager).includes(question), `a manager was offered the owner-only "${question}"`);
    assert.ok(suggestionsFor('import', false, owner).includes(question), `an owner was not offered "${question}"`);
  }
});

test('Arabic and English are the same questions in the same order', () => {
  for (const section of Object.keys(SECTION_SUGGESTIONS)) {
    for (const ctx of [reception, manager, owner]) {
      const ar = suggestionsFor(section, true, ctx);
      const en = suggestionsFor(section, false, ctx);
      assert.equal(ar.length, en.length, `${section} answers ${ar.length} Arabic and ${en.length} English questions`);
      ar.forEach((question, index) => {
        assert.match(question, /[\u0600-\u06FF]/, `${section} Arabic chip ${index} has no Arabic: ${question}`);
        assert.ok(!en.includes(question), `${section} English list repeats an Arabic chip`);
      });
    }
  }
});

test('an unknown screen falls back to the general questions, and the limit is respected', () => {
  assert.deepEqual(suggestionsFor('no-such-section', false, owner), GENERAL_SUGGESTIONS.map((s) => s.en).slice(0, 4));
  assert.equal(suggestionsFor('memberConsole', false, owner, 2).length, 2);
  assert.equal(suggestionsFor('memberConsole', false, owner, 1).length, 1);
});

test('every listed question is complete: both languages, a known need, no duplicates', () => {
  for (const [section, list] of Object.entries(SECTION_SUGGESTIONS)) {
    assert.ok(list.length > 0, `${section} has no questions`);
    for (const s of list) {
      assert.ok(s.ar.trim().length > 0 && s.en.trim().length > 0, `${section} has a half-written question`);
      if (s.needs !== undefined) assert.ok(['manage', 'admin'].includes(s.needs), `${section} has an unknown need ${s.needs}`);
    }
    const en = list.map((s) => s.en);
    assert.equal(new Set(en).size, en.length, `${section} lists the same question twice`);
  }
});
