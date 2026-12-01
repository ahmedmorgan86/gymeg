import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {parseAttlog,deviceTimeToUtc,acceptablePunches,punchDirection,punchEventId,admsOptions} from '../app/lib/adms.ts';
import {webhookSecret,pushToken,readPushToken,readClubRef,clubRef} from '../app/lib/device-secrets.ts';
import {ingestDeviceEvent,verifyDeviceSignature} from '../app/lib/device-bridge.ts';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

const key=Buffer.alloc(32,7);
test('push token is per club and device, tamper-proof', () => {
  const tok=pushToken(key,'club:a','dev-1');
  assert.deepEqual(readPushToken(tok,key),{owner:'club:a',device:'dev-1'});
  assert.equal(readPushToken(tok.replace('dev-1','dev-2'),key),null);
  assert.equal(readPushToken(tok.slice(0,-1)+(tok.endsWith('0')?'1':'0'),key),null);
  assert.equal(readPushToken(tok,Buffer.alloc(32,8)),null);
  assert.equal(readClubRef(clubRef('club:a')),'club:a');
  assert.notEqual(webhookSecret(key,'club:a','dev-1'),webhookSecret(key,'club:b','dev-1'));
  assert.equal(webhookSecret(key,'club:a','dev-1').length,64);
});
test('ATTLOG parsing: tab and space forms, junk ignored, status direction', () => {
  const rows=parseAttlog('12\t2026-12-01 10:00:00\t0\t15\t0\t0\t0\n7 2026-12-01 10:01:00 1\ngarbage\n\n');
  assert.deepEqual(rows.map(r=>[r.pin,r.stamp,r.status]),[['12','2026-12-01 10:00:00','0'],['7','2026-12-01 10:01:00','1']]);
  assert.equal(punchDirection('1'),'out');assert.equal(punchDirection('5'),'out');assert.equal(punchDirection('0'),'in');assert.equal(punchDirection('255'),'in');
  assert.match(admsOptions('SN1'),/GET OPTION FROM: SN1/);
});
test('device wall time uses the club time zone; old punches are skipped', () => {
  const now=Date.UTC(2026,11,1,10,0,0); // 12:00 in Cairo (UTC+2 in December)
  assert.equal(deviceTimeToUtc('2026-12-01 12:00:00','Africa/Cairo'),now);
  const r=acceptablePunches(parseAttlog('1\t2026-12-01 12:03:00\t0\n2\t2026-12-01 11:00:00\t0\n3\t2026-11-01 12:00:00\t0'),'Africa/Cairo',now);
  assert.deepEqual(r.ok.map(p=>p.pin),['1']);assert.equal(r.skipped,2);
});
test('simulated terminal: punches become visits through the same ingest as the webhook; unknown or disabled is rejected; duplicates ignored', () => {
  let s=emptyState();
  s=applyOperation(s,{type:'member.save',branch:'main',name:'Sim Member',phone:'',joined:'2026-12-01',expires:'2027-12-01'},'2026-12-01T10:00:00.000Z','t',()=>'m-sim');
  const m=s.members.at(-1);
  s.engagement={consents:[],sms:[],tickets:[],deviceEvents:[],devices:[{id:'dev-1',branch:'main',name:'Sim',enabled:true,mappings:[{person:'12',member:m.id}]}]};
  const now='2026-12-01T10:00:00.000Z';let n=0;const id=()=>'id'+(n++);
  const p={pin:'12',stamp:'2026-12-01 12:00:00',status:'0'};
  const ev={eventId:punchEventId('dev-1',p),personId:'12',direction:punchDirection(p.status),at:now};
  const r1=ingestDeviceEvent(s,'main','dev-1',ev,now,id);
  assert.equal(r1.duplicate,false);assert.equal(r1.state.visits.filter(v=>v.member===m.id).length,1);
  const r2=ingestDeviceEvent(r1.state,'main','dev-1',ev,now,id);assert.equal(r2.duplicate,true);
  assert.throws(()=>ingestDeviceEvent(s,'main','dev-1',{...ev,eventId:'x'.repeat(10),personId:'999'},now,id),/unknownPerson/);
  s.engagement.devices[0].enabled=false;
  assert.throws(()=>ingestDeviceEvent(s,'main','dev-1',ev,now,id),/disabledDevice/);
});
test('webhook signature with the per-club derived secret verifies; wrong secret fails', () => {
  const secret=webhookSecret(key,'club:a','dev-1'),ts=String(Math.floor(Date.now()/1000)),body='{"eventId":"abcdefgh","personId":"1","direction":"in","at":"2026-12-01T10:00:00Z"}';
  const sig=createHmac('sha256',secret).update(ts+'.'+body).digest('hex');
  assert.equal(verifyDeviceSignature(body,ts,sig,secret),true);
  assert.equal(verifyDeviceSignature(body,ts,sig,webhookSecret(key,'club:b','dev-1')),false);
});
