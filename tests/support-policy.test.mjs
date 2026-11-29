import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supportCommercialWriteBlocked,supportWriteBlocked} from '../app/lib/support-policy.ts';

test('Support blocks all business writes and device/member mutations, preserving reads, exit and ordinary sessions',()=>{
  for(const method of ['POST','PUT','PATCH','DELETE'])for(const path of ['/api/workspace','/api/team','/api/member-pin','/api/face','/api/backup','/api/whatsapp','/api/sms-dispatch','/api/member-messages'])assert.equal(supportWriteBlocked(method,path,true),true);
  for(const method of ['GET','HEAD','OPTIONS'])assert.equal(supportWriteBlocked(method,'/api/workspace',true),false);
  // The proxy must let POST reach /api/commercial so support.stop can be posted;
  // the route-level guard below is the real read-only boundary.
  assert.equal(supportWriteBlocked('POST','/api/commercial',true),false);
  assert.equal(supportWriteBlocked('POST','/api/workspace',false),false);
});

test('Commercial route permits only session exit during active support',()=>{
  assert.equal(supportCommercialWriteBlocked('support.stop',true),false);
  // select would set gymos-space and delete the support cookie, ending read-only silently.
  for(const action of ['select','settings','plan','quote','approve','reject','suspend','resume','club.update','club.delete','trial.start','claim','create','setup','support.start'])assert.equal(supportCommercialWriteBlocked(action,true),true,action);
  for(const action of ['select','support.stop','settings','club.delete'])assert.equal(supportCommercialWriteBlocked(action,false),false,action);
});

test('Commercial route applies the support guard before any action dispatch',()=>{
  const source=readFileSync(new URL('../app/api/commercial/route.ts',import.meta.url),'utf8');
  const store=source.indexOf('const store=await cookies();');
  const guard=source.indexOf("supportCommercialWriteBlocked(body.action,Boolean(store.get('gymos-support')?.value))");
  const stop=source.indexOf("body.action==='support.stop'");
  const dispatch=source.indexOf('commercialAction(user,body)');
  assert.ok(store>0&&guard>store&&stop>guard&&dispatch>guard);
});
