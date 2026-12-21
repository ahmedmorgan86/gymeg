import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {consentFromClubState, consentFromRow} from '../app/lib/whatsapp-consent.ts';

// The manual WhatsApp send asks one question: did this member agree? It used to answer it by
// reading the whole club, which took about six seconds on a live club. It now reads one row.
// These tests hold the two paths to the same decision, case by case, so the faster read can never
// quietly start sending to someone who never agreed.

const club = {members: [
  {id: 'agreed', whatsapp: {enabled: true}},
  {id: 'refused', whatsapp: {enabled: false}},
  {id: 'no-flag', whatsapp: {}},
  {id: 'no-object'},
]};

const cases = [
  ['consenting member', 'agreed', true],
  ['refusing member', 'refused', false],
  ['member without the flag', 'no-flag', false],
  ['member without a whatsapp object', 'no-object', false],
  ['member that does not exist', 'nobody', false],
];

test('the whole-club decision: only a literal true counts as agreed', () => {
  for (const [label, id, expected] of cases) {
    assert.equal(consentFromClubState(club, id), expected, label);
  }
});

test('the one-row read reaches the same decision for every case it can answer', () => {
  const rowFor = {agreed: 'true', refused: 'false'};
  for (const [label, id, expected] of cases) {
    const decided = consentFromRow(rowFor[id]);
    if (decided === null) {
      assert.equal(consentFromClubState(club, id), expected, `${label} falls back and still decides ${expected}`);
      continue;
    }
    assert.equal(decided, expected, label);
    assert.equal(decided, consentFromClubState(club, id), `${label}: both paths agree`);
  }
});

test('a row that cannot answer says so instead of guessing', () => {
  assert.equal(consentFromRow(undefined), null, 'no row');
  assert.equal(consentFromRow(null), null, 'a row without the flag');
  assert.equal(consentFromRow(''), null, 'an empty value');
  assert.equal(consentFromRow('1'), null, 'a value that is not the flag');
});

test('the manual send asks the one-row question, not the whole club', () => {
  const route = readFileSync(new URL('../app/api/whatsapp/route.ts', import.meta.url), 'utf8');
  assert.match(route, /if \(!\(await memberWhatsAppEnabled\(ctx\.owner, memberId\)\)\) return reply\(\{ error: 'consent' \}, 409\);/,
    'both manual-send paths ask memberWhatsAppEnabled');
  assert.equal((route.match(/memberWhatsAppEnabled\(ctx\.owner, memberId\)/g) ?? []).length, 2,
    'the two manual-send branches both use it');
  assert.doesNotMatch(route, /clubState\.members\.find/,
    'nothing on the manual send reads the whole club to check one member any more');
});
