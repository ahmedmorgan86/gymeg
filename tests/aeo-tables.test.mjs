import test from 'node:test';
import assert from 'node:assert/strict';
import {aeoPages} from '../app/lib/aeo-pages.ts';
import {splitParagraphs, strongParts} from '../app/lib/aeo-tables.ts';
import {readFileSync} from 'node:fs';

const copies = (page) => [page.ar, page.en];
const strings = (copy) => [copy.title, copy.description, copy.h1, copy.lead, ...copy.body.flatMap((b) => [b.h, ...b.paras, ...b.bullets]), ...copy.questions.flat()];
const arabic = /[\u0600-\u06FF]/;

test('pipe rows become a real table with a header and rows', () => {
  const blocks = splitParagraphs([
    'Intro paragraph.',
    '| Item | GymEG | Other |',
    '| --- | --- | --- |',
    '| Price | 500 EGP | unpublished |',
    '| Trial | 30 days | demo |',
    'Closing paragraph.'
  ]);
  assert.deepEqual(blocks.map((b) => b.kind), ['p', 'table', 'p']);
  assert.deepEqual(blocks[1].head, ['Item', 'GymEG', 'Other']);
  assert.deepEqual(blocks[1].rows, [['Price', '500 EGP', 'unpublished'], ['Trial', '30 days', 'demo']]);
});

test('a table without its separator row still renders as a table', () => {
  const blocks = splitParagraphs(['| A | B |', '| 1 | 2 |']);
  assert.equal(blocks.length, 1);
  assert.deepEqual(blocks[0].rows, [['1', '2']]);
});

test('every compare page keeps its comparison table', () => {
  const compare = aeoPages.filter((page) => page.slug.startsWith('/compare/'));
  assert.ok(compare.length >= 2, 'the compare pages exist');
  for (const page of compare) {
    for (const copy of copies(page)) {
      const tables = copy.body.flatMap((block) => splitParagraphs(block.paras)).filter((item) => item.kind === 'table');
      assert.ok(tables.length >= 1, `${page.slug} keeps a table`);
      assert.ok(tables[0].head.length >= 3, `${page.slug} table has three columns`);
      assert.ok(tables[0].rows.length >= 8, `${page.slug} table keeps its rows`);
    }
  }
});

test('the English pages carry no Arabic text and no leftover markup', () => {
  for (const page of aeoPages) {
    for (const text of strings(page.en)) {
      assert.doesNotMatch(text, arabic, `${page.slug} en copy is English: ${text.slice(0, 60)}`);
      if (text.trim().startsWith('|')) continue; // a table row: the renderer turns it into a table
      assert.doesNotMatch(text, /(^|\s)##\s/, `${page.slug} en copy has no markdown headings: ${text.slice(0, 60)}`);
      assert.doesNotMatch(text, /\s---(\s|$)/, `${page.slug} en copy has no rule markers: ${text.slice(0, 60)}`);
    }
  }
});

test('no page points at a sources section that is not on the page', () => {
  for (const page of aeoPages) {
    for (const copy of copies(page)) {
      for (const text of strings(copy)) {
        assert.doesNotMatch(text, /sources section|قسم المصادر/, `${page.slug} has no dangling sources reference: ${text.slice(0, 60)}`);
      }
    }
  }
});

test('a bold lead-in written as **label** becomes words, not asterisks', () => {
  const parts = strongParts('**كام السعر؟** 500 ج.م شهريًا.');
  assert.deepEqual(parts, [
    {text: 'كام السعر؟', strong: true},
    {text: ' 500 ج.م شهريًا.', strong: false},
  ]);
  assert.deepEqual(strongParts('no markers here'), [{text: 'no markers here', strong: false}]);
  const page = readFileSync(new URL('../app/aeo-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /function Bold/, 'the answer pages render the lead-in as bold text');
  assert.match(page, /<Bold text=\{item\.text\}/, 'paragraphs go through it');
});
