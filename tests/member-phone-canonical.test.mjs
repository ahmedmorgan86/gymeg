import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation,canonicalMemberPhone,memberPhoneTaken} from '../app/lib/domain.ts';

const now='2026-12-13T10:00:00Z';
const op=(s,type,data={})=>applyOperation(s,{type,branch:'main',...data},now,'QA',randomUUID);
const add=(s,phone,name='عضو')=>op(s,'member.save',{name,phone,joined:'2026-12-01',expires:'2027-12-01',branch:'main'});

test('a phone is stored in one shape, and text that is not a number is left alone', () => {
  assert.equal(canonicalMemberPhone('201210237652'), '+201210237652');
  assert.equal(canonicalMemberPhone('01210237652'), '+201210237652');
  assert.equal(canonicalMemberPhone('010 9790 5455'), '+201097905455');
  assert.equal(canonicalMemberPhone('٠١٠٩٧٩٠٥٤٥٥'), '+201097905455');
  assert.equal(canonicalMemberPhone('+20 109 790 5455'), '+201097905455');
  assert.equal(canonicalMemberPhone('+201097905455'), '+201097905455', 'an E.164 number is left as it is');
  assert.equal(canonicalMemberPhone('03 1234567'), '03 1234567', 'a landline is kept as typed');
});

test('a second live member cannot take a number another live member holds', () => {
  let s=add(emptyState(),'01097905455','أحمد');
  assert.equal(s.members.length,1);
  assert.equal(s.members[0].phone,'+201097905455');
  assert.throws(()=>add(s,'201097905455','مكرر'), /phoneTaken/);
  assert.throws(()=>add(s,'+20 109 790 5455','مكرر'), /phoneTaken/);
  s=add(s,'01210237652','تاني');
  assert.equal(s.members.length,2);
});

test('an archived member does not block the number, and editing keeps its own number', () => {
  let s=add(emptyState(),'01097905455','أحمد');
  s={...s,members:s.members.map(m=>({...m,archived:true}))};
  s=add(s,'01097905455','جديد');
  assert.equal(s.members.filter(m=>!m.archived).length,1);
  const live=s.members.find(m=>!m.archived);
  assert.equal(memberPhoneTaken(s,'01097905455',live.id,'main'),false);
  const edited=op(s,'member.save',{id:live.id,name:'أحمد بعد التعديل',phone:'01097905455',joined:'2026-12-01',expires:'2027-12-01'});
  assert.equal(edited.members.find(m=>m.id===live.id).name,'أحمد بعد التعديل');
});
