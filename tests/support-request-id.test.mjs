import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {SUPPORT_REQUEST_ALPHABET,SUPPORT_REQUEST_BYTE_LIMIT,encodeSupportRequestId} from '../app/lib/support-request-id.ts';

// Support request ids used to fold each random byte with % 62, and 256 is not a multiple
// of 62: letters 0-7 came up five times per 256 draws and the other 54 only four. These
// tests pin the rejection sampling that replaced it, including the tail bytes that made
// the old ids slightly more likely to start with A-H.

const once=(bytes)=>{let sent=false;return()=>{if(sent)throw new Error('drew twice');sent=true;return Uint8Array.from(bytes);};};

test('a byte in the biased tail is rejected instead of folded into the alphabet', () => {
 const tail=Array.from({length:SUPPORT_REQUEST_BYTE_LIMIT===248?8:256-SUPPORT_REQUEST_BYTE_LIMIT},(_,i)=>SUPPORT_REQUEST_BYTE_LIMIT+i);
 assert.deepEqual(tail,[248,249,250,251,252,253,254,255]);
 // Every byte here would have mapped onto A-H under %, so a length-1 id must skip all of
 // them and take the next accepted byte: 3 -> 'D'.
 let calls=0;
 const chunk=()=>{calls++;return Uint8Array.from(calls===1?[...tail,3]:[0]);};
 assert.equal(encodeSupportRequestId(chunk,1),'D');
 assert.equal(calls,1);
});

test('a draw made only of rejected bytes asks for more instead of returning short', () => {
 const chunks=[Uint8Array.from([255,254,253]),Uint8Array.from([65])];
 let i=0;
 assert.equal(encodeSupportRequestId(()=>chunks[i++],1),'D');
 assert.equal(i,2);
});

test('every accepted byte maps onto its own position in the alphabet', () => {
 const bytes=Array.from({length:SUPPORT_REQUEST_BYTE_LIMIT},(_,i)=>i);
 const id=encodeSupportRequestId(once(bytes),SUPPORT_REQUEST_BYTE_LIMIT);
 assert.equal(id.length,SUPPORT_REQUEST_BYTE_LIMIT);
 assert.equal(id,bytes.map(b=>SUPPORT_REQUEST_ALPHABET[b%SUPPORT_REQUEST_ALPHABET.length]).join(''));
 assert.ok(id.startsWith('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'));
});

test('a real id is 20 letters of the alphabet', () => {
 for(let i=0;i<200;i++){
  const id=encodeSupportRequestId(()=>randomBytes(32));
  assert.equal(id.length,20);
  assert.match(id,/^[A-Za-z0-9]{20}$/);
 }
});

test('ids do not repeat and do not lean towards the letters that used to be over-represented', () => {
 // 2000 draws put the spread's own noise close to the 1.15 bound, so the check failed on
 // roughly one run in twenty for no reason. More draws shrink that noise instead of loosening
 // the bound: the modulo bug this guards against sat at 1.25 and is still caught.
 const draws=8000,length=62;
 const seen=new Set();
 const counts=new Map([...SUPPORT_REQUEST_ALPHABET].map(c=>[c,0]));
 for(let i=0;i<draws;i++){
  const id=encodeSupportRequestId(()=>randomBytes(32),length);
  seen.add(id);
  for(const c of id)counts.set(c,(counts.get(c)??0)+1);
 }
 assert.equal(seen.size,draws,'every id is distinct');
 const values=[...counts.values()],expected=draws*length/length;
 // With % the eight lowest letters sat at 5/4 of the expected rate (1.25x); rejection
 // sampling keeps every letter within noise of 1.0.
 assert.ok(Math.max(...values)/Math.min(...values)<1.15,`spread ${Math.max(...values)/Math.min(...values)}`);
 assert.ok(values.every(v=>Math.abs(v-expected)/expected<0.15),'every letter is near its expected rate');
});

test('a length that cannot be filled is refused rather than looping forever', () => {
 assert.throws(()=>encodeSupportRequestId(()=>Uint8Array.from([0]),0),RangeError);
});
