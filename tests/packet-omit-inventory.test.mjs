// 24 December 2026: the lazy packet left `visits` out, and several surfaces read the collection
// directly, so the club read a confident 0 where the truth was "not loaded". Absence is not zero.
// The rule is about the field list, not about `visits` by name: this test reads OMITTABLE from the
// source, so a collection added tomorrow fails here until every reader handles the omission.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const packet = read('app/lib/workspace-packet.ts');
const fields = [...((packet.match(/OMITTABLE=\[([^\]]*)\]/) ?? [])[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const clientFiles = readdirSync(new URL('../app/', import.meta.url))
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => 'app/' + f);

test('the omission list is read from the source, and it is not empty', () => {
  assert.ok(fields.length >= 1, 'OMITTABLE parsed: ' + JSON.stringify(fields));
});

for (const field of fields) {
  test('every client reader of `' + field + '` handles the packet leaving it out', () => {
    const readers = clientFiles.filter((f) => new RegExp('(?:s|state|packet\\.state|p\\.state)\\??\\.' + field + '\\b').test(read(f)));
    assert.ok(readers.length > 0, 'the scan found readers at all');
    for (const file of readers) {
      const source = read(file);
      const handled =
        source.includes('lib/packet-omit') ||
        source.includes('omittedField(') ||
        source.includes('countOrUnknown(') ||
        source.includes(field + 'Omitted');
      assert.ok(handled, file + ' reads ' + field + ' but does not ask whether the packet omitted it');
    }
  });
}

test('the helper takes the field name, so a second omitted collection needs no new code', () => {
  const helper = read('app/lib/packet-omit.ts');
  assert.match(helper, /omittedField=\(omitted:readonly string\[\]\|null\|undefined,field:string\)/);
  assert.match(helper, /countOrUnknown=\(omitted:readonly string\[\]\|null\|undefined,field:string,rows/);
  assert.doesNotMatch(helper, /'visits'|"visits"/, 'no field is named inside the helper');
  assert.match(helper, /UNKNOWN_COUNT='—'/);
});

test('the surfaces that read the collection directly show a dash, not a zero', () => {
  const board = read('app/club-board.tsx');
  assert.match(board, /\{insideCount === null \? '—' : insideCount\}/, 'the in-club count');
  assert.match(board, /'حضور الفرع مش محمّل — افتح تبويب الحضور'/, 'and the list says not loaded instead of "nobody is inside"');
  const settings = read('app/club-settings.tsx');
  assert.match(settings, /branchToday=visitsOmitted\?null:/, 'the branch today column');
  assert.match(settings, /branchToday===null\?UNKNOWN_COUNT:num\(branchToday\)/, 'renders the dash');
  const consoleSource = read('app/member-console.tsx');
  assert.match(consoleSource, /p\.visitsOmitted\?undefined:/, 'the visit-day fallback never becomes an empty list');
  assert.match(consoleSource, /p\.visitsOmitted\?<p className="form-note" role="status">/, 'the member file keeps the line and says the figure is unknown');
  assert.match(consoleSource, /زيارات آخر 4 أسابيع: — \(المعلومة مش متاحة دلوقتي، مش صفر\)/, 'a dash, and the words that separate it from zero');
  const ops = read('app/operations.tsx');
  assert.match(ops, /todayStrict\|\|visitsOmitted\?/, 'the latest-visits list waits for its reader when the packet omitted visits');
  const profile = read('app/member-profile.tsx');
  assert.match(profile, /visitsOmitted\?<p role="status">/, 'the member visit log says not loaded instead of "no visits yet"');
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /const visitsOmitted=omittedField\(packet\?\.omitted,'visits'\);/, 'the workspace asks once');
  assert.match(workspace, /countOrUnknown\(packet\?\.omitted,'visits',visits\.filter/, 'the attendance hero uses it');
  assert.match(workspace, /strict\|\|shownToday===null\?UNKNOWN_COUNT:shownToday/, 'and renders the dash');
});
