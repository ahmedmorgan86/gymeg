import {test} from 'node:test';import assert from 'node:assert/strict';
import {memberSegment,segmentMembers,segmentCounts,segmentPhones,segmentMessage} from '../app/lib/segments.ts';
const members=[
 {id:'a',name:'Adam Mansour',phone:'+201012345678',gender:'male'},
 {id:'b',name:'Mona Ali',phone:'01098765432',gender:'female'},
 {id:'c',name:'Nour Hassan',phone:'',gender:'female'},
 {id:'d',name:'Unrecorded Person',phone:'0120000000',gender:undefined},
];

test('a member with no recorded gender is its own segment, never counted as a man or a woman',()=>{
 assert.equal(memberSegment({gender:undefined}),'unspecified');
 assert.equal(memberSegment({gender:'male'}),'male');
 const counts=segmentCounts(members);
 assert.deepEqual(counts,{all:4,male:1,female:2,unspecified:1});
 assert.deepEqual(segmentMembers(members,'female').map(m=>m.id),['b','c']);
 assert.deepEqual(segmentMembers(members,'all').map(m=>m.id),['a','b','c','d']);
});

test('phone lists skip members with no usable number and drop duplicates',()=>{
 const list=[{phone:'+201012345678'},{phone:'201012345678'},{phone:''},{phone:'123'},{phone:'01098765432'}];
 // One international form, no local digits: a wa.me link built from 010... reaches nobody.
 assert.deepEqual(segmentPhones(list),['201012345678','201098765432']);
});

test('one group message becomes a personal one by filling in the first name',()=>{
 assert.equal(segmentMessage('أهلًا {name}، العرض لسه شغال.',{name:'Mona Ali'}),'أهلًا Mona، العرض لسه شغال.');
 assert.equal(segmentMessage('Hi {name} and {name}',{name:'Adam Mansour'}),'Hi Adam and Adam');
 assert.equal(segmentMessage('No placeholder here',{name:'Adam'}),'No placeholder here');
});
