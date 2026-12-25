// The consent sentence greets the member by name, and the name is whatever the club typed into the
// record. Splitting on the first space said "عبد" to "عبد الرحمن محمد" and read a "— تجريبي" label
// as part of the name; both reached every consent sentence, in every club, at both doors (the page
// and the app) and in the line staff record (25 December 2026).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const {firstNameOf} = await import('../app/lib/member-name.ts');

test('an ordinary name is its first word', () => {
  assert.equal(firstNameOf('أحمد حسن حسن'), 'أحمد');
  assert.equal(firstNameOf('Ahmed Morgan'), 'Ahmed');
  assert.equal(firstNameOf('  سلمى   عادل  '), 'سلمى');
});

test('a compound first name keeps its second word', () => {
  assert.equal(firstNameOf('عبد الرحمن محمد'), 'عبد الرحمن', 'not "عبد", which is half a name');
  assert.equal(firstNameOf('أبو بكر علي'), 'أبو بكر');
  assert.equal(firstNameOf('أم كلثوم سيد'), 'أم كلثوم');
  assert.equal(firstNameOf('عبد الله'), 'عبد الله');
  assert.equal(firstNameOf('عبد'), 'عبد', 'a name that is only the prefix stays whole');
});

test('a label after a spaced dash is not part of the name', () => {
  assert.equal(firstNameOf('أحمد حسن حسن — تجريبي'), 'أحمد');
  assert.equal(firstNameOf('محمد حسن - demo'), 'محمد');
  assert.equal(firstNameOf('سلمى عادل / Salma'), 'سلمى');
});

test('a hyphen inside a name is not a label', () => {
  assert.equal(firstNameOf('محمد-أحمد سيد'), 'محمد-أحمد');
});

test('nothing to greet is an empty string, never "undefined"', () => {
  assert.equal(firstNameOf(''), '');
  assert.equal(firstNameOf('   '), '');
  assert.equal(firstNameOf(undefined), '');
  assert.equal(firstNameOf(null), '');
});

test('every door that writes a consent sentence uses the one rule', () => {
  const page = read('../app/consent/[token]/page.tsx');
  const linkRoute = read('../app/api/consent-link/route.ts');
  const appRoute = read('../app/api/member-whatsapp/route.ts');
  const domain = read('../app/lib/domain.ts');
  assert.match(page, /const firstName = firstNameOf\(member\.name\);/, 'the reception page');
  assert.match(linkRoute, /firstNameOf\(member\.name\)/, 'the answer written from the page');
  assert.match(appRoute, /firstNameOf\(member\.name\)/, 'the answer written from the member app');
  assert.match(domain, /firstNameOf\(m\.name\)/, 'the answer staff record for a member');
  for (const [name, source] of [['page', page], ['consent-link', linkRoute], ['member-whatsapp', appRoute], ['domain', domain]]) {
    assert.doesNotMatch(source, /name\.trim\(\)\.split\(\/\\s\+\/\)\[0\]|name\.trim\(\)\.split\(\/\\\\s\+\/\)\[0\]/, name + ' still splits the name by hand');
  }
});

test('a segmented send greets the member the same way', async () => {
  const {segmentMessage} = await import('../app/lib/segments.ts');
  assert.equal(segmentMessage('أهلاً {name}', {name: 'عبد الرحمن محمد'}), 'أهلاً عبد الرحمن');
  assert.equal(segmentMessage('Hi {name}', {name: 'أحمد حسن حسن — تجريبي'}), 'Hi أحمد');
  const segments = read('../app/lib/segments.ts');
  assert.doesNotMatch(segments, /\.trim\(\)\.split\(\/\\s\+\/\)\[0\]/, 'and not by its own split');
});
