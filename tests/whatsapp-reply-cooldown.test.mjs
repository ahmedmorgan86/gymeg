import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluateAutoReply,evaluateAutoReplyWithTrace} from '../app/lib/wppconnect.ts';
import {describeSkip,routeInbound} from '../app/lib/whatsapp-router.ts';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const routeSource=read('../app/api/whatsapp/wpp-webhook/route.ts');
const reportSource=read('../app/api/whatsapp/worker/report/route.ts');
const migration=read('../supabase/migrations/20261215180000_whatsapp_auto_reply_sends.sql');

// The three rules as they sit in production on 15 Dec: one per class, 60-minute cooldown each.
const rules=[
  {id:'router-sales-ar',enabled:true,keywords:['بكام','سعر'],reply_text:'sales',cooldown_minutes:60},
  {id:'router-support-ar',enabled:true,keywords:['مش بيفتح','مش شغال'],reply_text:'support',cooldown_minutes:60},
  {id:'router-booking-ar',enabled:true,keywords:['احجز','حصة'],reply_text:'booking',cooldown_minutes:60},
];

// The live sequence: sales answered 17:45:28Z, then support 18:14:57Z and booking 18:15:08Z.
const salesSentAt='2026-12-15T17:45:28.570Z';
const supportAt='2026-12-15T18:14:57.092Z';
const bookingAt='2026-12-15T18:15:08.390Z';
const call=(text,nowIso,extra)=>({rules,inboundText:text,isFirstMessage:false,nowIso,timeZone:'Africa/Cairo',vars:{},...extra});

test('a sales reply does not silence a support question on the same thread',()=>{
  const lastSentByRule={'router-sales-ar':salesSentAt};
  const support=evaluateAutoReplyWithTrace(call('التطبيق مش بيفتح عندي',supportAt,{lastSentByRule}));
  assert.equal(support.match?.matchedRuleId,'router-support-ar');

  const booking=evaluateAutoReplyWithTrace(call('عايز احجز حصة بكرة',bookingAt,{lastSentByRule}));
  assert.equal(booking.match?.matchedRuleId,'router-booking-ar');

  // What the thread-wide stamp did on 15 Dec: the same support question, muted by the sales reply.
  const threadWide=evaluateAutoReply(call('التطبيق مش بيفتح عندي',supportAt,{lastAutoReplyAt:salesSentAt}));
  assert.equal(threadWide,null,'the single thread timestamp is what swallowed the support question');
});

test('a rule still waits out its own cooldown',()=>{
  const lastSentByRule={'router-sales-ar':salesSentAt};
  const again=evaluateAutoReplyWithTrace(call('بكام الاشتراك الشهري',supportAt,{lastSentByRule}));
  assert.equal(again.match,null);
  assert.deepEqual(again.skips.filter((s)=>s.ruleId==='router-sales-ar'),[{ruleId:'router-sales-ar',reason:'cooldown'}]);

  // Past the hour, the same rule answers again.
  const later=evaluateAutoReplyWithTrace(call('بكام الاشتراك الشهري','2026-12-15T18:46:00.000Z',{lastSentByRule}));
  assert.equal(later.match?.matchedRuleId,'router-sales-ar');
});

test('every rule that did not answer comes back with its reason',()=>{
  const lastSentByRule={'router-sales-ar':salesSentAt};
  const {match,skips}=evaluateAutoReplyWithTrace(call('التطبيق مش بيفتح عندي',supportAt,{lastSentByRule}));
  assert.equal(match?.matchedRuleId,'router-support-ar');
  // Sales was skipped for its cooldown, and reported as such rather than silently dropped.
  assert.ok(skips.some((s)=>s.ruleId==='router-sales-ar'&&s.reason==='cooldown'));
});

test('the skip audit line names the rule and the reason, and never the message',()=>{
  const decision=routeInbound('بكام الاشتراك الشهري');
  const detail=describeSkip(decision,[{ruleId:'router-sales-ar',reason:'cooldown'},{ruleId:'router-booking-ar',reason:'no_keyword'}]);
  assert.match(detail,/^intent=sales confidence=0\.95 path=sales/);
  assert.match(detail,/skip=cooldown:router-sales-ar no_keyword:router-booking-ar/);
  assert.doesNotMatch(detail,/الاشتراك/,'no message body in the audit line');
  assert.match(describeSkip(decision,[],'opt_out'),/skip=opt_out$/);
  assert.match(describeSkip(decision,[]),/skip=no_rule$/);
});

test('the cooldown starts on the send, not on the queue',()=>{
  // Nothing in the webhook stamps the thread's timestamp any more; only the worker report does,
  // and only when the provider said sent.
  assert.doesNotMatch(routeSource,/SET last_auto_reply_at = now\(\)/);
  assert.match(reportSource,/markReplyResult\(client, \{[\s\S]{0,400}status === 'sent' \? 'sent' : 'failed'/);
  assert.match(reportSource,/message_type === 'auto_reply'/);
  assert.match(reportSource,/SET last_auto_reply_at = now\(\)/);
  // The gate is read per rule, under a savepoint, so a database without the migration still answers.
  assert.match(routeSource,/lastSentByRuleForThread\(client, conn\.owner_id, conn\.branch, inboxId\)/);
  assert.match(routeSource,/SAVEPOINT reply_ledger_read[\s\S]{0,600}ROLLBACK TO SAVEPOINT reply_ledger_read/);
  // Both replies a rule queues get a ledger row, and a message no rule answered leaves an audit row.
  assert.equal((routeSource.match(/recordReplyQueued\(client, \{/g)??[]).length,2);
  // Four skip lines since 16 Dec 2026: the opt-out, a confident message no rule matched, and one
  // on each reply branch for the club switch that withholds a reply the router would have sent.
  // Five skip lines since 24 December 2026: the four above, plus the group branch, which writes
  // skip=group because a message that is never answered must not look like one nobody read.
  assert.equal((routeSource.match(/'router\.skip'/g)??[]).length,5);
});

test('the migration records sends per rule without widening access',()=>{
  assert.match(migration,/CREATE TABLE IF NOT EXISTS gymos\.whatsapp_auto_reply_sends/);
  assert.match(migration,/PRIMARY KEY \(owner_id, outbox_id\)/);
  assert.match(migration,/WHERE status = 'sent'/,'only a sent reply feeds a cooldown');
  assert.match(migration,/ENABLE ROW LEVEL SECURITY/);
  assert.match(migration,/FORCE ROW LEVEL SECURITY/);
  assert.match(migration,/CREATE POLICY whatsapp_auto_reply_sends_scope[\s\S]{0,300}app\.gym_owner/);
});
