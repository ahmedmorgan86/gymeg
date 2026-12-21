import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const route = readFileSync(new URL('../app/api/whatsapp/route.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../app/manual-whatsapp.tsx', import.meta.url), 'utf8');
const server = readFileSync(new URL('../app/lib/whatsapp-server.ts', import.meta.url), 'utf8');

function block(source, start, end) {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `missing ${start}`);
  const to = end ? source.indexOf(end, from) : source.length;
  assert.ok(to > from, `missing ${end}`);
  return source.slice(from, to);
}

test('a member who has not agreed is refused with 409 consent before anything is queued', () => {
  const manual = block(route, "if (body.action === 'wpp.sendReminder')", "if (body.action === 'wpp.runReminders')");
  const gate = manual.indexOf("return reply({ error: 'consent' }, 409)");
  const insert = manual.indexOf('INSERT INTO gymos.whatsapp_outbox');
  assert.ok(gate > 0, 'the manual send must answer 409 consent');
  assert.ok(insert > gate, 'consent must be checked before the outbox row is written');
  assert.match(manual.slice(gate - 260, gate), /memberWhatsAppEnabled\(ctx\.owner, memberId\)/, 'the check asks the member consent question, so a club-recorded refusal is refused too');
  assert.match(readFileSync(new URL('../app/lib/whatsapp-consent.ts', import.meta.url), 'utf8'), /whatsapp\?\.enabled === true/, 'and that question is the member consent flag itself');
  assert.doesNotMatch(manual.slice(0, gate), /INSERT INTO gymos\.whatsapp_outbox/, 'no outbox write may happen before the consent check');
});

test('the automatic sweep skips every member who has not agreed', () => {
  const sync = block(server, 'export async function syncManualRemindersToWppOutbox', 'export async function enqueuePulseWhatsApp');
  const skip = sync.indexOf('member.whatsapp?.enabled !== true');
  assert.ok(skip > 0, 'the sweep must skip members without consent');
  const insert = sync.indexOf('INSERT INTO gymos.whatsapp_outbox');
  assert.ok(insert > skip, 'the consent skip must come before the outbox insert');
});

test('the panel says nothing was sent instead of claiming a consent refusal was delivered', () => {
  const send = block(panel, 'async function sendViaWpp', 'async function runAllDueViaWpp');
  assert.doesNotMatch(send, /error!=='clubChanged'/, 'a catch-all 409 must not be read as success');
  const consent = send.indexOf("code==='consent'");
  const mark = send.indexOf('setSentKeys(');
  assert.ok(consent > 0, 'the panel must branch on the consent refusal');
  assert.ok(send.indexOf('مفيش رسالة اتبعتت') > consent, 'the consent branch must say nothing was sent');
  assert.ok(!send.slice(consent, send.indexOf("}else if(code==='alreadyQueued')")).includes('setSentKeys('), 'a consent refusal must not mark the reminder as sent');
  assert.ok(mark > 0);
  assert.match(send.slice(send.indexOf("code==='alreadyQueued'"), send.indexOf('setNotice', send.indexOf("code==='alreadyQueued'"))), /alreadyQueued/, 'only the duplicate case keeps the sent-today wording');
});
