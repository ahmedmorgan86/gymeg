import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {applyOperation,emptyState} from '../app/lib/domain.ts';
import {memberPhone} from '../app/lib/member-console.ts';
import {displayMemberPhone,normalizeMemberPhone} from '../app/lib/member-phone-format.ts';
import {previewImport} from '../app/lib/legacy-import.ts';
import {memberHaystack} from '../app/lib/member-search.ts';
import {whatsappPhone} from '../app/lib/whatsapp.ts';

const now='2026-12-25T20:00:00.000Z';

// Every shape a club actually writes a number in reaches one stored form. These are the
// shapes that used to be refused at reception ("must be 11 digits") or stored as typed and
// then dropped at send time.
test('every way a person writes the same number reaches one E.164 form',()=>{
  for(const input of [
    '01012345678','0101 234 5678','0101-234-5678','0101.234.5678','(0101) 234 5678',
    '+201012345678','+20 101 234 5678','00201012345678','0020 101 234 5678','201012345678',
    '1012345678',' 01012345678 ','٠١٠١٢٣٤٥٦٧٨','٠١٠ ١٢٣٤ ٥٦٧٨','۰۱۰۱۲۳۴۵۶۷۸',
  ]) assert.equal(normalizeMemberPhone(input),'+201012345678',JSON.stringify(input));
});

test('a number that is already E.164 is left alone, and another country keeps its own code',()=>{
  assert.equal(normalizeMemberPhone('+201012345678'),'+201012345678');
  assert.equal(normalizeMemberPhone('+447911123456'),'+447911123456');
  assert.equal(normalizeMemberPhone('+966501234567'),'+966501234567');
});

test('text that is not a number comes back null instead of being guessed',()=>{
  for(const input of ['','   ','abc','not a phone','010001','0123456789','+0','0101234567890123456',null,undefined,42])
    assert.equal(normalizeMemberPhone(input),null,String(input));
});

// A guess that is wrong sends a message to a stranger. These are the shapes the old rule
// turned into a confident international number; none of them is one.
test('a bare run of digits without a country code is refused, not guessed',()=>{
  for(const input of ['12345678','034567890','2012345678','447911123456','966501234567','01012345678 ext 12','01012345678x'])
    assert.equal(normalizeMemberPhone(input),null,input);
});

test('the club still reads the local form whatever is stored',()=>{
  assert.equal(displayMemberPhone('+201012345678'),'01012345678');
  assert.equal(displayMemberPhone('01012345678'),'01012345678');
  assert.equal(displayMemberPhone('+447911123456'),'+447911123456');
  assert.equal(displayMemberPhone('landline 03 1234567'),'landline 03 1234567');
});

test('reception accepts any format and returns the stored form',()=>{
  assert.equal(memberPhone('0101 234 5678'),'+201012345678');
  assert.equal(memberPhone('٠١٠١٢٣٤٥٦٧٨'),'+201012345678');
  assert.equal(memberPhone('1012345678'),'+201012345678');
  assert.equal(memberPhone('',true),'','an optional empty phone stays empty');
  assert.throws(()=>memberPhone('not a phone'),/phone11/);
  assert.throws(()=>memberPhone(''),/phone11/,'a required empty phone is still refused');
});

// A landline or a hand-written foreign number is a real number the club keeps. Refusing it
// blocked the whole member form, including editing that member's name.
test('a landline is kept as typed instead of blocking the member form',()=>{
  assert.equal(memberPhone('03 1234567'),'03 1234567');
  assert.equal(memberPhone('+961 1 234 567'),'+9611234567');
});

function club(phone){
  let s=emptyState();
  s=applyOperation(s,{type:'member.save',branch:'main',name:'Number Proof',phone,joined:'2026-12-01',expires:'2027-01-05'},now,'admin',randomUUID);
  return s;
}

test('a saved member stores E.164, whatever the club typed',()=>{
  for(const typed of ['01012345678','0101 234 5678','٠١٠١٢٣٤٥٦٧٨','00201012345678','+20 101 234 5678'])
    assert.equal(club(typed).members[0].phone,'+201012345678',typed);
});

test('a number that cannot be read is kept exactly as typed rather than mangled',()=>{
  assert.equal(club('03 1234567').members[0].phone,'03 1234567','a landline is kept as typed');
  assert.equal(club('+961 1 234 567').members[0].phone,'+9611234567','a foreign number with its code is read');
});

// A mobile typed one digit short or long is a typo, not a landline: keeping it would park the
// member on a number that reaches nobody without ever saying so.
test('a mistyped mobile is refused instead of stored',()=>{
  assert.throws(()=>memberPhone('010000000015'),/phone11/);
  assert.throws(()=>memberPhone('0101234567'),/phone11/);
  assert.throws(()=>club('010000000015'),/phone11/,'storage refuses it too, it does not save an empty phone');
});

// The club's "this number will not arrive" warning and the sender must be the same rule.
// When they disagree the club is told one thing and the message does another.
test('the warning and the send path agree on every stored shape',()=>{
  for(const stored of ['01012345678','+201012345678','٠١٠١٢٣٤٥٦٧٨','1012345678','034567890','2012345678','01012345678 ext 12','12345678','','abc']){
    assert.equal(whatsappPhone(stored)!==null,normalizeMemberPhone(stored)!==null,stored);
  }
});

test('an old local-form number still sends: the read path reads it the same way',()=>{
  assert.equal(whatsappPhone('01012345678'),'201012345678','stored before this change');
  assert.equal(whatsappPhone('+201012345678'),'201012345678','stored after this change');
  assert.equal(whatsappPhone('٠١٠١٢٣٤٥٦٧٨'),'201012345678','Arabic-Indic digits written by hand');
  assert.equal(whatsappPhone('1012345678'),'201012345678','no leading zero');
  assert.equal(whatsappPhone('not a phone'),null);
});

test('the member search finds the number the club types, not the stored shape',()=>{
  const s=club('01012345678');
  const m=s.members[0];
  assert.ok(memberHaystack(m).includes('01012345678'),'local form finds the member');
  assert.ok(memberHaystack(m).includes('201012345678'),'international form finds the member');
});

test('a legacy import normalises the phone and drops stray spaces in the barcode',()=>{
  const s=emptyState();
  const result=previewImport(s,'main','old-system','members',[{
    id:'42',name:'Imported Member',phone:'+20 101 234 5678',joined:'2026-01-01',expires:'2027-01-01',card:'1234 5678',
  }],'2026-12-25');
  assert.equal(result.errors.length,0,JSON.stringify(result.errors));
  const member=result.state.members[0];
  assert.equal(member.phone,'+201012345678');
  assert.equal(member.card,'12345678');
});
