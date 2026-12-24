import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');

test('the sales branch sits inside onmessage, after normalisation and before the club dedupe',()=>{
  const source=read('../app/api/whatsapp/wpp-webhook/route.ts');
  const onmessage=source.indexOf("event === 'onmessage'");
  const branch=source.indexOf("conn.branch === 'sales'");
  // 24 December 2026: the dedupe stopped being a SELECT in the flow. The message is stored with
  // ON CONFLICT ... DO NOTHING and the insert's rowCount decides, so the anchor is the call that
  // stores it - the branch still has to run before that, or a sales row is stored as club mail.
  const clubDedupe=source.indexOf('const stored = await storeInboundOnce(');
  assert.ok(onmessage>0&&branch>0&&clubDedupe>0,'all three anchors exist');
  assert.ok(branch>onmessage,'the branch is inside the onmessage block');
  assert.ok(branch<clubDedupe,'the branch runs before the club dedupe');
  // The session's own events must not be skipped by the sales branch.
  const connectEvents=source.indexOf("event === 'qrcode'");
  assert.ok(connectEvents>0&&connectEvents<onmessage,'qrcode/phoneCode handling stays before the branch');
});

test('the pull loop never asks the club opt-out list about a sales row',()=>{
  const source=read('../app/api/whatsapp/worker/pull/route.ts');
  assert.match(source,/const isSales = j\.branch === 'sales'/);
  assert.match(source,/const phoneDigest = !isSales && to \? whatsappPhoneDigest\(to\) : null/);
  assert.match(source,/o\.branch <> 'sales' OR \(EXTRACT\(hour FROM now\(\) AT TIME ZONE 'Africa\/Cairo'\) BETWEEN 10 AND 19\)/);
  assert.match(source,/sc\.state = 'active'/);
});

test('the migration carries the bound, the allowlist, the receipt and the policies',()=>{
  const sql=read('../supabase/migrations/20261215120000_sales_desk.sql');
  assert.match(sql,/position int NOT NULL CHECK \(position BETWEEN 1 AND 3\)/);
  assert.match(sql,/UNIQUE \(owner_id, contact_id, position\)/);
  assert.match(sql,/CREATE UNIQUE INDEX IF NOT EXISTS sales_messages_provider_dedup/);
  assert.match(sql,/BEFORE INSERT OR UPDATE OF payload, branch ON gymos\.whatsapp_outbox/);
  assert.match(sql,/AFTER UPDATE ON gymos\.whatsapp_outbox/);
  assert.match(sql,/SET sent_at = COALESCE\(sent_at, now\(\)\)/);
  assert.match(sql,/RAISE EXCEPTION 'sales_outbox_not_allowlisted'/);
  assert.match(sql,/app\.sales_scope/);
  assert.match(sql,/GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA gymos_sales TO gymos_app/);
  // The digest must hash the bare digits, the same string whatsappPhoneDigest hashes.
  assert.match(sql,/extensions\.digest\(p, 'sha256'\)/);
  assert.doesNotMatch(sql,/digest\('\s*\+\s*'/);
});

test('the app digest no longer forces a plus onto a locally written number',()=>{
  const source=read('../app/lib/whatsapp-server.ts');
  assert.match(source,/export function whatsappPhoneDigest\(raw:string\)\{const normalized=whatsappPhone\(raw\);/);
  assert.doesNotMatch(source,/whatsappPhone\(raw\.startsWith\('\+'\)\?raw:'\+'\+raw\)/);
});
