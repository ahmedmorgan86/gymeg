import {test} from 'node:test';import assert from 'node:assert/strict';
import {
 SEGMENT_SEND_CONFIRM_ABOVE,SEGMENT_SEND_MAX,segmentBatchKey,segmentDailyRemaining,segmentOutboxId,segmentRecipients,segmentSendDecision,segmentSendText,
} from '../app/lib/segment-send.ts';

// Consent is opt-in, so every member expected to be reachable carries
// whatsapp:{enabled:true}. 'f' switched it off, and 'h' and 'i' never answered:
// a member who never answered must be skipped, not treated as a yes.
const members=[
 {id:'a',name:'Adam Mansour',phone:'01012345678',gender:'male',branch:'main',archived:false,demo:false,whatsapp:{enabled:true}},
 {id:'b',name:'Mona Ali',phone:'+201098765432',gender:'female',branch:'main',archived:false,demo:false,whatsapp:{enabled:true}},
 {id:'c',name:'Nour Hassan',phone:'',gender:'female',branch:'main',archived:false,demo:false,whatsapp:{enabled:true}},
 {id:'d',name:'Archived Man',phone:'01055555555',gender:'male',branch:'main',archived:true,demo:false,whatsapp:{enabled:true}},
 {id:'e',name:'Demo Woman',phone:'01066666666',gender:'female',branch:'main',archived:false,demo:true,whatsapp:{enabled:true}},
 {id:'f',name:'No Consent',phone:'01077777777',gender:'female',branch:'main',archived:false,demo:false,whatsapp:{enabled:false}},
 {id:'g',name:'Same Phone As Adam',phone:'01012345678',gender:'male',branch:'main',archived:false,demo:false,whatsapp:{enabled:true}},
 {id:'h',name:'Unrecorded Person',phone:'01200000000',gender:undefined,branch:'main',archived:false,demo:false},
 {id:'i',name:'Never Answered',phone:'01099999999',gender:'female',branch:'main',archived:false,demo:false},
];

test('the women segment reaches only live women with a number and WhatsApp left on',()=>{
 const {recipients,skipped}=segmentRecipients(members,'female');
 assert.deepEqual(recipients.map(r=>r.memberId),['b']);
 assert.equal(skipped.noNumber,1,'a woman with no number is skipped');
 assert.equal(skipped.notEligible,1,'a demo woman is skipped');
 assert.equal(skipped.noConsent,2,'a woman who switched WhatsApp off, and one who never answered, are both skipped');
 assert.equal(skipped.otherSegment,4,'men and unrecorded members are not in the women segment');
});

test('archived members, demo members and members without a usable number never receive a segment message',()=>{
 const {recipients}=segmentRecipients(members,'all');
 const ids=recipients.map(r=>r.memberId);
 assert.ok(!ids.includes('c'),'no number');
 assert.ok(!ids.includes('d'),'archived');
 assert.ok(!ids.includes('e'),'demo');
 assert.ok(!ids.includes('f'),'WhatsApp switched off');
 assert.ok(!ids.includes('h'),'never answered, so no consent');
 assert.ok(!ids.includes('i'),'never answered, so no consent');
 assert.ok(ids.includes('a')&&ids.includes('b'));
});

test('two member cards on the same phone get one message, not two',()=>{
 const {recipients,skipped}=segmentRecipients(members,'all');
 assert.equal(recipients.filter(r=>r.to==='201012345678').length,1);
 assert.equal(skipped.duplicateNumber,1);
});

test('the same segment, text and day produce the same rows, so pressing send twice cannot send twice',()=>{
 const first=segmentBatchKey({owner:'o1',branch:'main',segment:'female',text:'عرض  التجديد   الشهر ده',day:'2026-12-06'});
 const second=segmentBatchKey({owner:'o1',branch:'main',segment:'female',text:'عرض التجديد الشهر ده',day:'2026-12-06'});
 assert.equal(first,second,'a stray space is the same message');
 assert.equal(segmentOutboxId(first,'b'),segmentOutboxId(second,'b'));
 const tomorrow=segmentBatchKey({owner:'o1',branch:'main',segment:'female',text:'عرض التجديد الشهر ده',day:'2026-12-07'});
 assert.notEqual(first,tomorrow,'a new day is a new batch');
 const otherText=segmentBatchKey({owner:'o1',branch:'main',segment:'female',text:'رسالة تانية',day:'2026-12-06'});
 assert.notEqual(first,otherText,'different text is a different batch');
 const otherSegment=segmentBatchKey({owner:'o1',branch:'main',segment:'all',text:'عرض التجديد الشهر ده',day:'2026-12-06'});
 assert.notEqual(first,otherSegment,'a different segment is a different batch');
 assert.notEqual(segmentOutboxId(first,'b'),segmentOutboxId(first,'a'),'one row per member');
});

test('a large send needs a second confirmation and nothing above the hard cap is accepted',()=>{
 assert.equal(segmentSendDecision({recipients:0,remaining:250,confirmed:false}),'noRecipients');
 assert.equal(segmentSendDecision({recipients:SEGMENT_SEND_CONFIRM_ABOVE,remaining:250,confirmed:false}),'ok');
 assert.equal(segmentSendDecision({recipients:SEGMENT_SEND_CONFIRM_ABOVE+1,remaining:250,confirmed:false}),'confirmLarge');
 assert.equal(segmentSendDecision({recipients:SEGMENT_SEND_CONFIRM_ABOVE+1,remaining:250,confirmed:true}),'ok');
 assert.equal(segmentSendDecision({recipients:SEGMENT_SEND_MAX+1,remaining:1000,confirmed:true}),'tooMany');
 assert.equal(segmentSendDecision({recipients:10,remaining:9,confirmed:true}),'dailyLimit');
 assert.equal(segmentSendDecision({recipients:10,remaining:0,confirmed:true}),'dailyLimit');
});

test("today's remaining messages come from the worker's own counter",()=>{
 assert.equal(segmentDailyRemaining({limit:250,sentToday:10,sentDay:'2026-12-06',today:'2026-12-06'}),240);
 assert.equal(segmentDailyRemaining({limit:250,sentToday:250,sentDay:'2026-12-06',today:'2026-12-06'}),0);
 assert.equal(segmentDailyRemaining({limit:250,sentToday:250,sentDay:'2026-12-05',today:'2026-12-06'}),250,'a new day starts the limit again');
 assert.equal(segmentDailyRemaining({limit:0,sentToday:0,sentDay:'',today:'2026-12-06'}),250,'no stored limit falls back to the worker default');
});

test('a message keeps its own line breaks out of the way and its length bounded',()=>{
 assert.equal(segmentSendText('  عرض\n\nالتجديد  '),'عرض التجديد');
 assert.equal(segmentSendText('x'.repeat(2000)).length,900);
});
