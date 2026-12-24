import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

import {
  readInboundSender,
  readInboundText,
  replyAddress,
  senderDisplay,
  senderThreadKey,
} from '../app/lib/wpp-inbound.ts';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const routeSource=read('../app/api/whatsapp/wpp-webhook/route.ts');
const hash=(value)=>createHash('sha256').update(value).digest('hex');

test('the text is read from the key that actually carries it, and the key is reported',()=>{
  assert.deepEqual(readInboundText({body:'بكام الاشتراك؟'}),{text:'بكام الاشتراك؟',source:'body'});
  assert.deepEqual(readInboundText({content:'السلام عليكم'}),{text:'السلام عليكم',source:'content'});
  assert.deepEqual(readInboundText({text:'عايز احجز حصة'}),{text:'عايز احجز حصة',source:'text'});
  assert.deepEqual(readInboundText({caption:'صورة الفاتورة'}),{text:'صورة الفاتورة',source:'caption'});
  assert.deepEqual(readInboundText({message:{body:'رسالة جوه الرسالة'}}),{text:'رسالة جوه الرسالة',source:'message.body'});
  assert.deepEqual(readInboundText({message:{text:'نص متداخل'}}),{text:'نص متداخل',source:'message.text'});
  // A body that is present but blank must not win over a key that has text.
  assert.deepEqual(readInboundText({body:'   ',content:'مش شغال'}),{text:'مش شغال',source:'content'});
});

test('nothing is invented when the event carries no text',()=>{
  for(const payload of [{},{body:''},{body:'   '},{body:null},{message:{}},null,undefined]){
    assert.deepEqual(readInboundText(payload),{text:'',source:'none'});
  }
});

test('text is bounded to the same length the route always used',()=>{
  const long='x'.repeat(9000);
  assert.equal(readInboundText({body:long}).text.length,4000);
});

test('a linked id is never read as a phone number',()=>{
  assert.deepEqual(readInboundSender('201012345678@c.us'),{kind:'phone',digits:'201012345678'});
  assert.deepEqual(readInboundSender('+20 101 234 5678'),{kind:'phone',digits:'201012345678'});
  assert.deepEqual(readInboundSender('23949492670633@lid'),{kind:'lid',digits:'23949492670633'});
  assert.deepEqual(readInboundSender('123456789012345@lid'),{kind:'lid',digits:'123456789012345'});
  assert.deepEqual(readInboundSender('120363012345678901@g.us'),{kind:'group',digits:'120363012345678901'});
  for(const bad of ['',null,undefined,'@lid','abc@c.us']) assert.deepEqual(readInboundSender(bad),{kind:'none'});
});

test('a phone keeps its exact thread key and a LID cannot collide with one',()=>{
  // The key a phone had before this change: sha256 of its normalized digits.
  assert.equal(senderThreadKey({kind:'phone',digits:'201012345678'},hash),hash('201012345678'));
  assert.equal(senderThreadKey({kind:'lid',digits:'23949492670633'},hash),hash('lid:23949492670633'));
  assert.notEqual(senderThreadKey({kind:'lid',digits:'201012345678'},hash),senderThreadKey({kind:'phone',digits:'201012345678'},hash));
  assert.equal(senderThreadKey({kind:'none'},hash),null);
});

test('the inbox shows a LID as a LID, not as a phone number',()=>{
  assert.equal(senderDisplay({kind:'phone',digits:'201012345678'}),'+201012345678');
  assert.equal(senderDisplay({kind:'lid',digits:'23949492670633'}),'lid:23949492670633');
  assert.equal(senderDisplay({kind:'none'}),'');
  assert.doesNotMatch(senderDisplay({kind:'lid',digits:'23949492670633'}),/^\+/);
});

test('a group is its own thread, and never a phone or a member',()=>{
  const group={kind:'group',digits:'120363012345678901'};
  assert.equal(senderThreadKey(group,hash),hash('group:120363012345678901'));
  assert.notEqual(senderThreadKey(group,hash),senderThreadKey({kind:'phone',digits:'120363012345678901'},hash));
  assert.equal(senderDisplay(group),'group:120363012345678901');
  assert.equal(replyAddress(group,null),'120363012345678901@g.us');
  assert.doesNotMatch(senderDisplay(group),/^\+/);
});

test('the webhook reads the text and the sender through the helpers, and logs the source',()=>{
  assert.match(routeSource,/readInboundText\(payload\)/);
  assert.doesNotMatch(routeSource,/typeof payload\.body === 'string' \? payload\.body/,'the route no longer trusts body alone');
  assert.match(routeSource,/readInboundSender\(payload\.from\)/);
  assert.match(routeSource,/senderThreadKey\(sender,/);
  assert.match(routeSource,/inbound\.source !== 'body'/);
  assert.match(routeSource,/inbound\.source/);
  // The thread shows the display form; the send address is unchanged.
  assert.match(routeSource,/matchedMemberId, phoneHash, displayPhone, threadName/);
});

test('a reply to a linked id goes to its chat id, because WPP refuses it as a phone',()=>{
  // Probed live on 15 Dec 17:46Z: phone "83786356273244" → wpp_400, "83786356273244@lid" → sent.
  assert.equal(replyAddress({kind:'lid',digits:'83786356273244'},'+83786356273244'),'83786356273244@lid');
  assert.equal(replyAddress({kind:'phone',digits:'201012345678'},'+201012345678'),'+201012345678');
  assert.equal(replyAddress({kind:'none'},null),null);
});

test('the webhook sends to the reply address and clears the sticky flag when a rule answers',()=>{
  assert.match(routeSource,/const replyTo = replyAddress\(sender, normalized\)/);
  assert.match(routeSource,/to: replyTo, text: match\.replyText/);
  assert.match(routeSource,/to: replyTo,\n\s+text: renderWhatsAppText/);
  // A thread answered by a rule is no longer waiting for a person. The cooldown is not stamped
  // here any more: it starts when the provider accepts the send, so a failed reply buys no silence.
  assert.match(routeSource,/SET needs_human = false WHERE owner_id = \$1 AND id = \$2/);
  assert.doesNotMatch(routeSource,/SET last_auto_reply_at = now\(\)/);
});
