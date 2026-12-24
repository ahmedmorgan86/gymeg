// 24 December 2026: on the live 390 frame the reception role was shown controls it could not use -
// the subscriptions tab did nothing, the board's quick check-in opened a dialog reception may not
// open, and the dues card carried a collect action for a role that cannot collect. A control shown
// to a role must work or say it is not available; a button that does nothing is worse than none.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the phone tab bar carries only pages the role can open', () => {
  const src = read('app/workspace.tsx');
  const block = src.slice(src.indexOf('const phoneTabs='), src.indexOf('.filter((n):n is', src.indexOf('const phoneTabs=')));
  assert.match(block, /\.filter\(id=>canOpenPage\(id\)\)/, 'a tab the role cannot open is dropped, not rendered dead');
  // canOpenPage is the one place that answers it, and reception is the role it exists for.
  assert.match(src, /function canOpenPage\(id:Page\)\{[^}]*packet\?\.role==='reception'/);
});

test('the board actions belong to the roles that can perform them', () => {
  const board = read('app/club-board.tsx');
  assert.match(board, /canCheckin\?: boolean;/, 'the board knows whether this role may check a member in');
  assert.match(board, /canAdd\?: boolean;/, 'and whether it may add one');
  assert.match(board, /\{canCheckin && <button type="button" className=\{styles\.primary\} onClick=\{\(\) => onTask\?\.\('checkin'\)\}/, 'quick check-in renders only when it works');
  assert.match(board, /\{canAdd && <button type="button" className=\{styles\.ghost\} onClick=\{\(\) => onTask\?\.\('members'\)\}/, 'add a member renders only when it works');
  const ws = read('app/workspace.tsx');
  assert.match(ws, /canCheckin=\{canEdit\|\|can\('visit\.add'\)\}/, 'a reception holding visit.add still gets it');
  assert.match(ws, /canAdd=\{canEdit\|\|can\('member\.register'\)\}/, 'and one holding member.register still gets its button');
});

test('the dues card never offers a collect action to a role that cannot collect', () => {
  const board = read('app/club-board.tsx');
  const card = board.slice(board.indexOf("'مستحقات معلقة'"), board.indexOf("'الحاضرون الآن'"));
  assert.ok(card.length > 0, 'the dues card is still there');
  const collects = card.match(/\{canCollect &&/g) ?? [];
  assert.ok(collects.length >= 1, 'every collect control sits behind canCollect');
  assert.equal(card.match(/onTask\?\.\('collect'\)/g)?.length, collects.length, 'no collect action outside a canCollect gate');
  assert.match(card, /مش متاح لدورك/, 'and a role that may not see money is told so');
});
