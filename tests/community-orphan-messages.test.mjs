import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {communityMessage,pruneOrphanCommunityMessages,validateCommunity} from '../app/lib/community.ts';

const now='2026-12-25T08:00:00Z';
const op=(s,type,extra={})=>applyOperation(s,{type,branch:'main',...extra},now,'operator',randomUUID);
const member=(s,extra={})=>op(s,'member.save',{name:'Sara Ali',phone:'01000000001',joined:'2026-12-01',expires:'2027-01-01',...extra});

test('a member deleted behind the app does not break the next write',()=>{
  let s=member(emptyState());
  const id=s.members.at(-1).id;
  s=op(s,'community.reply',{member:id,text:'hi there'});
  assert.equal(s.community.messages.length,1);
  // A cleanup script removes the member straight from storage and leaves the message behind.
  s.members=s.members.filter(m=>m.id!==id);
  assert.doesNotThrow(()=>validateCommunity(s));
  assert.equal(s.community.messages.length,0);
  // The next write of any kind drops the orphan instead of failing the whole request.
  s=op(s,'member.save',{name:'Omar Ali',phone:'01000000002',joined:'2026-12-01',expires:'2027-01-01'});
  assert.equal(s.community.messages.length,0);
  assert.equal(s.members.length,1);
});

test('pruning keeps live members messages and reports the number it dropped',()=>{
  let s=member(emptyState());
  const kept=s.members.at(-1).id;
  s=member(s,{name:'Omar Ali',phone:'01000000002'});
  const gone=s.members.at(-1).id;
  s=op(s,'community.reply',{member:kept,text:'first'});
  s=op(s,'community.reply',{member:gone,text:'second'});
  assert.equal(s.community.messages.length,2);
  s.members=s.members.filter(m=>m.id!==gone);
  assert.equal(pruneOrphanCommunityMessages(s),1);
  assert.deepEqual(s.community.messages.map(m=>m.member),[kept]);
  assert.equal(pruneOrphanCommunityMessages(s),0);
});

test('a demo member who still exists keeps their messages',()=>{
  // 25 December 2026: a demo member is a member the club made, not a row that is missing. Morgan Club's
  // members are all demo rows, so treating them as orphans deleted the whole community on the first write.
  const s=member(emptyState());
  const id=s.members.at(-1).id;
  s.community={posts:[],messages:[communityMessage.parse({id:'x1',branch:'main',member:id,side:'staff',actor:'operator',text:'hi',at:now})]};
  s.members[0].demo=true;
  assert.equal(pruneOrphanCommunityMessages(s),0);
  assert.equal(s.community.messages.length,1);
});

test('a message from a member who is gone is still dropped',()=>{
  const s=member(emptyState());
  const id=s.members.at(-1).id;
  s.community={posts:[],messages:[communityMessage.parse({id:'x2',branch:'main',member:id,side:'staff',actor:'operator',text:'bye',at:now})]};
  s.members=s.members.filter(x=>x.id!==id);
  assert.equal(pruneOrphanCommunityMessages(s),1);
  assert.equal(s.community.messages.length,0);
});

test('validation still rejects duplicate ids, and prunes a message on an unknown branch',()=>{
  const s=member(emptyState());
  const id=s.members.at(-1).id;
  const row={id:'x1',branch:'main',member:id,side:'staff',actor:'operator',text:'hi',at:now};
  s.community={posts:[],messages:[communityMessage.parse(row),communityMessage.parse({...row,text:'again'})]};
  assert.throws(()=>validateCommunity(s),/community duplicate/);
  s.community={posts:[],messages:[communityMessage.parse({...row,branch:'missing'})]};
  assert.doesNotThrow(()=>validateCommunity(s));
  assert.equal(s.community.messages.length,0);
});

test('a post on an unknown branch is still rejected',()=>{
  const s=member(emptyState());
  s.community={messages:[],posts:[{id:'p1',branch:'missing',title:'x',body:'y',publishAt:now,enabled:true,actor:'operator',at:now}]};
  assert.throws(()=>validateCommunity(s),/community branch/);
});
