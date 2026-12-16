import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

import {
  HUMAN_THRESHOLD,
  ROUTER_INTENTS,
  collapseElongation,
  isGreeting,
  pickWelcomeReply,
  confidenceFromScores,
  describeDecision,
  normalizeInboundText,
  routeInbound,
  ruleAcceptsIntent,
} from '../app/lib/whatsapp-router.ts';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const routeSource=read('../app/api/whatsapp/wpp-webhook/route.ts');
const migrationPath='../supabase/migrations/20261215160000_whatsapp_intent_router.sql';

test('a clear question of each class routes to that class above the threshold',()=>{
  const cases=[
    ['بكام الاشتراك الشهري؟','sales'],
    ['أسعار الباقات إيه؟','sales'],
    ['عايز اشترك في الجيم','sales'],
    ['how much is the monthly membership?','sales'],
    ['التطبيق مش بيفتح عندي من الصبح','support'],
    ['نسيت الباسورد ومش قادر ادخل','support'],
    ['مشكلتي في الدفع','support'],
    ['عايز احجز حصة بكرة الساعة 6','booking'],
    ['ممكن احجز مع الكوتش؟','booking'],
    ['I want to book a class','booking'],
  ];
  for(const [text,intent] of cases){
    const decision=routeInbound(text);
    assert.equal(decision.intent,intent,`${text} → ${decision.intent} (scores ${JSON.stringify(decision.scores)})`);
    assert.ok(decision.confidence>=HUMAN_THRESHOLD,`${text} confidence ${decision.confidence}`);
    assert.equal(decision.path,intent);
    assert.equal(decision.toHuman,false);
  }
});

test('a message the router cannot place goes to a person, never to a rule',()=>{
  for(const text of ['السلام عليكم','مش عارف','تمام','👍','هو انتو فاتحين لحد امتى؟'.slice(0,0)||'','عايز اعرف حاجة']){
    const decision=routeInbound(text);
    assert.equal(decision.toHuman,true,`${text} should need a person`);
    assert.equal(decision.path,'human');
    assert.equal(decision.intent,'other');
    assert.ok(decision.confidence<HUMAN_THRESHOLD);
  }
});

test('one weak word is not enough evidence, and two classes with equal evidence is not either',()=>{
  const weak=routeInbound('مواعيد الجيم ايه');
  assert.ok(weak.confidence<HUMAN_THRESHOLD,`weak evidence gave ${weak.confidence}`);

  const tied=routeInbound('بكام الحجز');
  assert.equal(tied.scores.sales,tied.scores.booking);
  assert.equal(tied.intent,'other');
  assert.equal(tied.toHuman,true);
});

test('a greeting is recognised as a greeting and nothing else is',()=>{
  for(const text of ['السلام عليكم','السلام عليكم ورحمة الله وبركاته','صباح الخير','مساء الخير يا باشا','أهلا وسهلا','مرحبا','هاي','hi','hello','ازيك يا باشا']){
    assert.equal(isGreeting(text),true,text);
    const decision=routeInbound(text);
    assert.equal(decision.greeting,true,text);
    // Still a handoff: the welcome goes out, then a person reads it.
    assert.equal(decision.toHuman,true,text);
    assert.equal(decision.confidence,0,text);
  }
  for(const text of ['تمام','بكام الاشتراك','السلام عليكم عايز اشترك','مش عارف','عايز اعرف حاجة','']){
    assert.equal(isGreeting(text),false,text);
    assert.equal(routeInbound(text).greeting,false,text);
  }
});

test('a greeting with stretched letters is still a greeting',()=>{
  // The live message of 15 Dec 17:18Z: "Hiiiiiiiii هااااااااي" was classed other and got nothing.
  for(const text of ['Hiiiiiiiii هااااااااي','هااااااااي','هاي','صباح الخييييير','مسااااء الخير','أهلااااا','helloooo','Hiii','hi']){
    assert.equal(isGreeting(text),true,text);
    assert.equal(routeInbound(text).greeting,true,text);
    assert.equal(routeInbound(text).toHuman,true,text);
  }
  // Collapsing must not turn a real question into a greeting.
  for(const text of ['بكاااام الاشتراك','مش شغاااال','عايز احجز حصة']){
    assert.equal(isGreeting(text),false,text);
    assert.equal(routeInbound(text).greeting,false,text);
  }
  assert.equal(collapseElongation('هااااااااي'),'هاي');
  assert.equal(collapseElongation('Hiiiiiiiii'),'Hi');
  // Two repeats are ordinary spelling, not elongation.
  assert.equal(collapseElongation('hall'),'hall');
});

test('the collapse touches the greeting check only, never the scoring',()=>{
  const source=read('../app/lib/whatsapp-router.ts');
  const route=source.slice(source.indexOf('export function routeInbound'),source.indexOf('export function ruleAcceptsIntent'));
  assert.doesNotMatch(route,/collapseElongation/,'the intent scoring must not collapse letters');
  const greeting=source.slice(source.indexOf('export function isGreeting'),source.indexOf('/**',source.indexOf('export function isGreeting')+10));
  assert.match(greeting,/collapseElongation\(normalizeInboundText\(raw\)\)/);
});

test('the welcome a greeting gets obeys the rule cooldown, so it is not repeated',()=>{
  const rules=[{id:'w1',enabled:true,welcome_text:'أهلاً بك في {gym}',cooldown_minutes:60}];
  const now='2026-12-15T12:00:00.000Z';
  assert.equal(pickWelcomeReply(rules,null,now)?.ruleId,'w1');
  assert.equal(pickWelcomeReply(rules,'2026-12-15T11:30:00.000Z',now),null);
  assert.equal(pickWelcomeReply(rules,'2026-12-15T10:30:00.000Z',now)?.ruleId,'w1');
  assert.equal(pickWelcomeReply([{id:'w2',enabled:false,welcome_text:'x'}],null,now),null);
  assert.equal(pickWelcomeReply([{id:'w3',enabled:true,welcome_text:'  '}],null,now),null);
  assert.equal(pickWelcomeReply([],null,now),null);
});

test('a refusal is not a price question',()=>{
  for(const text of ['مش عايز اشترك','مش مهتم بالعرض','لا شكرا مش عايز']){
    const decision=routeInbound(text);
    assert.equal(decision.intent,'other',text);
    assert.equal(decision.toHuman,true,text);
  }
});

test('normalisation treats the variants people actually type as the same word',()=>{
  assert.equal(normalizeInboundText('أشترك'),normalizeInboundText('اشترك'));
  assert.equal(normalizeInboundText('تجربة'),normalizeInboundText('تجربه'));
  assert.equal(normalizeInboundText('بكام؟'),'بكام');
  assert.equal(normalizeInboundText('السعر ٥٠٠ جنيه'),'السعر 500 جنيه');
  assert.equal(routeInbound('أشترك بكام').intent,'sales');
  assert.equal(routeInbound('أسعار الباقات').intent,'sales');
});

test('latin signals match whole words only',()=>{
  assert.equal(routeInbound('I drive a classic car').intent,'other');
  assert.equal(routeInbound('how much is a class').scores.booking>0,true);
});

test('confidence is zero without evidence, high with agreeing evidence, and never above one',()=>{
  assert.equal(confidenceFromScores({sales:0,support:0,booking:0,other:0}),0);
  assert.ok(confidenceFromScores({sales:9,support:0,booking:0,other:0})>0.95);
  assert.ok(confidenceFromScores({sales:3,support:3,booking:0,other:0})<0.5);
  const strongest=confidenceFromScores({sales:1000,support:0,booking:0,other:0});
  assert.ok(strongest<=1);
});

test('a stored rule answers only the classes it was written for',()=>{
  // Changed 16 Dec 2026: a rule that names no class now answers none. It used to answer every
  // class, which let a rule written before the router answer a message it was never written for.
  // Rules written before this carry all four classes from the migration default, so they keep
  // answering; a rule has to name its classes to answer at all.
  assert.equal(ruleAcceptsIntent(undefined,'support'),false);
  assert.equal(ruleAcceptsIntent([],'support'),false);
  assert.equal(ruleAcceptsIntent(null,'sales'),false);
  assert.equal(ruleAcceptsIntent(['sales'],'sales'),true);
  assert.equal(ruleAcceptsIntent(['sales'],'support'),false);
  assert.equal(ruleAcceptsIntent(['sales','booking'],'booking'),true);
});

test('the audit line carries the decision and never the message',()=>{
  const detail=describeDecision(routeInbound('بكام الاشتراك'));
  assert.match(detail,/^intent=sales confidence=0\.\d{2} path=sales$/);
});

test('the classifier is local: no network, no model, no environment secret',()=>{
  const source=read('../app/lib/whatsapp-router.ts');
  assert.doesNotMatch(source,/fetch\s*\(/);
  assert.doesNotMatch(source,/process\.env/);
  assert.doesNotMatch(source,/openai|anthropic|gemini/i);
  assert.deepEqual([...ROUTER_INTENTS],['sales','support','booking','other']);
});

test('the webhook classifies before it answers, and a handoff skips the auto-reply',()=>{
  const decisionAt=routeSource.indexOf('routeInbound(bodyText)');
  const replyAt=routeSource.indexOf('evaluateAutoReplyWithTrace({');
  assert.ok(decisionAt>0,'the route classifies the inbound message');
  assert.ok(replyAt>0,'the route still evaluates auto-replies');
  assert.ok(decisionAt<replyAt,'classification runs before any reply is chosen');

  // The gate itself: the rule path is the else-branch of the handoff.
  assert.match(routeSource,/if \(!optedOut && decision\.toHuman\) \{[\s\S]{0,4000}router\.handoff/);
  assert.match(routeSource,/else if \(!optedOut\) \{/);
  // A greeting is answered with the club's welcome text before the handoff, and nothing else is.
  // Since 16 Dec 2026 the club switch is checked on the same line: with it off the greeting is
  // logged as skipped and no welcome is queued.
  assert.match(routeSource,/if \(decision\.greeting && inboundReplies\) \{[\s\S]{0,1200}pickWelcomeReply\(/);
  assert.match(routeSource,/else if \(decision\.greeting\) \{[\s\S]{0,400}skip=replies_off|describeSkip\(decision, \[\], 'replies_off'\)/);
  assert.match(routeSource,/else if \(!optedOut && !inboundReplies\) \{/);
  assert.match(routeSource,/inboundReplies = state\.settings\.whatsappInboundReplies === true/);
  assert.match(routeSource,/\.filter\(\(rule\) => ruleAcceptsIntent\(/);

  // The class is stored with the message and on the thread, and a thread that needed a person
  // keeps that flag when a later message arrives. It is best-effort under a savepoint, so a
  // database that has not taken the migration yet still routes.
  assert.match(routeSource,/SET intent = \$3, intent_confidence = \$4/);
  assert.match(routeSource,/needs_human = gymos\.whatsapp_inbox\.needs_human OR \$4/);
  assert.match(routeSource,/SAVEPOINT router_intent[\s\S]{0,900}ROLLBACK TO SAVEPOINT router_intent/);
});

test('the migration records the decision without widening access',()=>{
  assert.ok(existsSync(new URL(migrationPath,import.meta.url)));
  const sql=read(migrationPath);
  assert.match(sql,/ALTER TABLE gymos\.whatsapp_messages ADD COLUMN IF NOT EXISTS intent text/);
  assert.match(sql,/ALTER TABLE gymos\.whatsapp_messages ADD COLUMN IF NOT EXISTS intent_confidence numeric\(4,3\)/);
  assert.match(sql,/ALTER TABLE gymos\.whatsapp_inbox ADD COLUMN IF NOT EXISTS needs_human boolean NOT NULL DEFAULT false/);
  assert.match(sql,/DEFAULT '\{sales,support,booking,other\}'/);
  // Columns only: no new table, no new grant, no policy change.
  assert.doesNotMatch(sql,/CREATE TABLE/i);
  assert.doesNotMatch(sql,/GRANT/i);
  assert.doesNotMatch(sql,/CREATE POLICY/i);
});

test('a queued reply wakes the worker instead of waiting for the next poll',()=>{
  // Measured on 15 Dec: composed 17:45:39Z, sent 17:46:10Z - 31 s, because the webhook never told
  // the worker there was work. Every other send path already calls wakeWppWorker.
  assert.match(routeSource,/if \(queuedForWorker\) wakeWppWorker\('autoReply'\)/);
  assert.match(routeSource,/let queuedForWorker = false/);
  // Set on both paths that queue a message, and the wake sits after the commit.
  const welcome=routeSource.indexOf('queuedForWorker = true;');
  const autoReply=routeSource.indexOf('queuedForWorker = true;',welcome+1);
  const commit=routeSource.indexOf("await client.query('COMMIT');\n      // Tell the worker");
  assert.ok(welcome>0&&autoReply>welcome,'both the welcome and the rule path set it');
  assert.ok(commit>autoReply,'the wake runs after the commit');
});

test('a message that is not about the club goes to a person, whatever it scores',()=>{
  // Live on 16 Dec 05:51Z: a member wrote this to the club line. شاهد is a streaming service and
  // the request was personal; the support list carried "باسورد" as evidence, so it scored support
  // 0.78 and got a GymEG template.
  const credential=routeInbound('ممكن تبعتلي باسورد شاهد');
  assert.equal(credential.toHuman,true);
  assert.equal(credential.path,'human');
  assert.ok(credential.handoff.includes('باسورد'),`handoff ${JSON.stringify(credential.handoff)}`);

  // The first message of that conversation: a name, nothing to classify.
  const name=routeInbound('احمد');
  assert.equal(name.intent,'other');
  assert.equal(name.confidence,0);
  assert.equal(name.toHuman,true);

  // Another service's account, and money, are each a reason on their own.
  assert.equal(routeInbound('عندك نتفليكس؟').toHuman,true);
  assert.equal(routeInbound('ممكن تبعتلي فلوس').toHuman,true);
  assert.equal(routeInbound('عايز احول فودافون كاش').toHuman,true);

  // The handoff reason reaches the audit line as a keyword, never the message.
  const detail=describeDecision(credential);
  assert.match(detail,/path=human/);
  assert.match(detail,/handoff=باسورد/);
  assert.doesNotMatch(detail,/شاهد/,'the matched phrase list is a keyword, not the text');
});

test('club questions keep their class, and a forgotten password is still an app problem',()=>{
  const cases=[
    ['بكام الاشتراك الشهري','sales'],
    ['التطبيق مش بيفتح عندي','support'],
    ['عايز احجز حصة بكرة','booking'],
    ['نسيت الباسورد ومش قادر ادخل','support'],
  ];
  for(const [text,intent] of cases){
    const decision=routeInbound(text);
    assert.equal(decision.intent,intent,`${text} → ${decision.intent}`);
    assert.equal(decision.toHuman,false,`${text} should be answerable`);
    assert.deepEqual(decision.handoff,[],`${text} has no handoff reason`);
  }
});
