import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nextMembershipNumber,membershipPrefix,isCardEcho,renumberMemberships} from '../app/lib/membership-number.ts';

const member=(id,joined,extra={})=>({id,name:id,phone:'',joined,expires:joined,demo:false,archived:false,branch:'b1',consent:true,...extra});
const state=members=>({members});

test('membership number is the registration date then a serial',()=>{
  assert.equal(membershipPrefix('2026-12-05'),'20261205-');
  assert.equal(nextMembershipNumber(state([]),'2026-12-05'),'20261205-0001');
  assert.equal(nextMembershipNumber(state([member('a','2026-12-05',{membershipNumber:'20261205-1'})]),'2026-12-05'),'20261205-0002');
  assert.equal(nextMembershipNumber(state([member('a','2026-12-05',{membershipNumber:'20261205-0007'})]),'2026-12-05'),'20261205-0008');
});

test('each registration date counts on its own',()=>{
  const s=state([member('a','2026-12-05',{membershipNumber:'20261205-0003'}),member('b','2026-12-06',{membershipNumber:'20261206-0001'})]);
  assert.equal(nextMembershipNumber(s,'2026-12-05'),'20261205-0004');
  assert.equal(nextMembershipNumber(s,'2026-12-06'),'20261206-0002');
  assert.equal(nextMembershipNumber(s,'2026-12-07'),'20261207-0001');
});

test('a card code echoed into the membership number is not a chosen number',()=>{
  assert.equal(isCardEcho(member('a','2026-12-05',{card:'GYM-100'})),true);
  assert.equal(isCardEcho(member('a','2026-12-05',{card:'GYM-100',membershipNumber:'GYM-100'})),true);
  assert.equal(isCardEcho(member('a','2026-12-05',{cards:[{code:'GYM-100'},{code:'GYM-101'}],membershipNumber:'GYM-101'})),true);
  assert.equal(isCardEcho(member('a','2026-12-05',{card:'GYM-100',membershipNumber:'20261205-1'})),false);
});

test('renumbering rewrites only echoed numbers, oldest first, and never touches cards',()=>{
  const a=member('a','2026-12-05',{card:'GYM-100',membershipNumber:'GYM-100'});
  const b=member('b','2026-12-05',{card:'GYM-101',membershipNumber:'GYM-101'});
  const c=member('c','2026-12-05',{card:'GYM-102',membershipNumber:'20261205-0005'});
  const d=member('d','2026-12-06',{card:'GYM-103'});
  const s=state([b,a,c,d]);
  assert.equal(renumberMemberships(s),3);
  assert.equal(a.membershipNumber,'20261205-0001');
  assert.equal(b.membershipNumber,'20261205-0002');
  assert.equal(c.membershipNumber,'20261205-0005','chosen number is kept');
  assert.equal(d.membershipNumber,'20261206-0001');
  assert.deepEqual([a.card,b.card,c.card,d.card],['GYM-100','GYM-101','GYM-102','GYM-103']);
  assert.equal(renumberMemberships(s),0,'second run changes nothing');
});

test('registration stops copying the card code into the membership number',()=>{
  const domain=readFileSync(new URL('../app/lib/domain.ts',import.meta.url),'utf8');
  assert.equal(/m\.membershipNumber\s*=\s*String\(op\.code\)/.test(domain),false);
  assert.match(domain,/membershipNumber:nextMembershipNumber\(s,op\.joined\)/);
});

test('the member console offers the measurements section directly',()=>{
  const console=readFileSync(new URL('../app/member-console.tsx',import.meta.url),'utf8');
  assert.match(console,/mode==='measurements'&&<MemberMeasurementsPanel/);
  assert.match(console,/القياسات و InBody/);
});
