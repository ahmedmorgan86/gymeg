import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// An archived member who still owes money disappeared from the members screen: the archived rows
// were built only when the "archived" filter was on, and the table showed either the archived set
// or the active set, never both. So the Debts filter read 2,430 on Morgan Club while the report's
// current outstanding read 8,082 - the 5,652 belonged to 14 archived members, one of them without
// the archived mark at all. Leaving the club does not erase the debt.

const console_ = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');
const report = readFileSync(new URL('../app/lib/full-report.ts', import.meta.url), 'utf8');

test('the archived rows are built whether or not the archived filter is on', () => {
  assert.match(console_, /const archivedRows=p\.state\.members\.filter\(m=>m\.branch===p\.branch&&m\.archived\)/,
    'archivedRows is gated on the filter again, so an archived debtor vanishes from every other view');
});

test('a member who owes money stays in the list after archiving', () => {
  assert.match(console_, /filters\.includes\('archived'\)\?archivedRows:\[\.\.\.indexed,\.\.\.archivedRows\.filter\(\(\{summary\}\)=>summary\.debt>0\)\]/,
    'the default list must be the active members plus the archived ones who still owe');
});

test('every archived row says it is archived', () => {
  assert.match(console_, /\{m\.archived&&<span className=\{styles\.neutral\}>\{t\('مؤرشف','Archived'\)\}<\/span>\}/,
    'an archived member must carry the mark in the row, not only in the filter that shows them');
});

test('the report counts every outstanding invoice, archived member or not', () => {
  assert.match(report, /t\('المديونية الحالية','Current outstanding invoices'\),minor\(\(s\.invoices\?\?\[\]\)\.reduce\(\(n,i\)=>n\+outstanding\(s,i\),0\)\)/,
    'the report is the other half of this number; if it starts filtering by archive the two screens disagree again');
});
