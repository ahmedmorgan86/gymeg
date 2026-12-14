import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
const now='2026-12-14T12:45:00Z',op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'Ahmed Morgan',randomUUID);
const consentLines=(s)=>s.events.filter(e=>e.kind.startsWith('member.consent'));

test('recording a consent leaves its own line: who, when, for which member and the new state',()=>{
 let s=op(emptyState(),'member.save',{name:'Synthetic Member',phone:'01097905455',joined:'2026-12-01',expires:'2027-01-01',consent:false});
 const m=s.members.at(-1);
 assert.deepEqual(consentLines(s),[],'a member saved without consent says nothing about consent');
 s=op(s,'member.details',{id:m.id,name:'Synthetic Member',phone:'01097905455',address:'',notes:'',subscriptionNotes:'',gender:'unspecified',consent:true});
 const lines=consentLines(s);
 assert.equal(lines.length,1);
 assert.equal(lines[0].kind,'member.consent.given');
 assert.equal(lines[0].subject,m.id,'the line must name the member');
 assert.equal(lines[0].actor,'Ahmed Morgan','the line must name who recorded it');
 assert.equal(lines[0].at,now,'the line must carry when');
 assert.equal(lines[0].detail,'Synthetic Member','the feed shows the member next to the actor');
 assert.equal(s.members.find(x=>x.id===m.id).consent,true);
});

test('withdrawing is its own line, and saving the same answer again is silent',()=>{
 let s=op(emptyState(),'member.save',{name:'Synthetic Member',phone:'01097905455',joined:'2026-12-01',expires:'2027-01-01',consent:true});
 const m=s.members.at(-1);
 assert.deepEqual(consentLines(s),[],'registering with consent is covered by the registration line');
 s=op(s,'member.details',{id:m.id,name:'Synthetic Member',phone:'01097905455',address:'',notes:'',subscriptionNotes:'',gender:'unspecified',consent:true});
 assert.deepEqual(consentLines(s),[],'saving the same answer must not invent a change');
 s=op(s,'member.details',{id:m.id,name:'Synthetic Member',phone:'01097905455',address:'',notes:'',subscriptionNotes:'',gender:'unspecified',consent:false});
 assert.equal(consentLines(s).length,1);
 assert.equal(consentLines(s)[0].kind,'member.consent.withdrawn');
 assert.equal(s.members.find(x=>x.id===m.id).consent,false);
});

test('the feed has a label for both kinds, in both languages',()=>{
 const src=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');
 assert.match(src,/"member\.consent\.given":t\(/);
 assert.match(src,/"member\.consent\.withdrawn":t\(/);
});
