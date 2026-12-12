import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {displayDate,displayDateTime,displayTime} from '../app/lib/display-date.ts';

const CAIRO='Africa/Cairo';
const stamp='2026-12-07T11:02:07Z'; // 1:02 PM in Cairo

test('one clock convention: dd/mm/yyyy and a 12-hour time with no seconds',()=>{
 assert.equal(displayDate(stamp),'07/12/2026');
 assert.equal(displayTime(stamp,false,CAIRO),'1:02\u00A0PM');
 assert.equal(displayTime(stamp,true,CAIRO),'01:02\u00A0م');
 assert.equal(displayDateTime(stamp,false,CAIRO),'07/12/2026\u00A0·\u00A01:02\u00A0PM');
 assert.equal(displayDateTime(stamp,true,CAIRO),'07/12/2026\u00A0·\u00A001:02\u00A0م');
});

test('a trial banner end no longer prints a 24-hour clock or seconds',()=>{
 const end='2027-01-06T11:02:07Z'; // the rehearsal trial banner value
 const shown=displayDateTime(end,false,CAIRO);
 assert.equal(shown,'06/01/2027\u00A0·\u00A01:02\u00A0PM');
 assert.ok(!/\d:\d\d:\d\d/.test(shown),'no seconds');
 assert.ok(!/\b(1[3-9]|2[0-3]):\d\d\b/.test(shown),'no 24-hour clock');
});

test('an empty or unreadable value stays empty instead of printing Invalid Date',()=>{
 assert.equal(displayDateTime(undefined,false,CAIRO),'');
 assert.equal(displayDateTime(null,true,CAIRO),'');
 assert.equal(displayDateTime('',false,CAIRO),'');
 assert.equal(displayDateTime('not a date',false,CAIRO),'not a date');
});

// Guard: every screen, the member portal included, formats dates and times through
// app/lib/display-date, because a raw toLocale* call drops hour12 and prints seconds
// and a bare ISO day prints yyyy-mm-dd instead of dd/mm/yyyy.
// classes-calendar and announcements already render 12-hour times without seconds.
const ALLOW=new Set(['app/classes-calendar.tsx','app/announcements.tsx']);
function walk(dir){
 return readdirSync(dir).flatMap(name=>{
  const path=join(dir,name);
  if(statSync(path).isDirectory())return walk(path);
  return /\.(tsx|ts)$/.test(name)?[path]:[];
 });
}
test('no console screen formats a Date with toLocale* directly',()=>{
 const offenders=walk('app').filter(path=>{
  if(ALLOW.has(path.replace(/\\/g,'/')))return false;
  return /new Date\([^)]*\)\.toLocale(String|TimeString|DateString)/.test(readFileSync(path,'utf8'));
 });
 assert.deepEqual(offenders,[],'use displayDate / displayTime / displayDateTime instead');
});

test('the member app formats its dates and times through display-date too',()=>{
 const member=readdirSync('app/member').filter(n=>/\.tsx$/.test(n)).map(n=>'app/member/'+n);
 assert.ok(member.length>0,'the member app files are found');
 const offenders=member.filter(path=>{
  const text=readFileSync(path,'utf8');
  return /new Date\([^)]*\)\.toLocale(String|TimeString|DateString)/.test(text)
   || /\{(data\.)?member\.(expires|joined)\}/.test(text)
   || /(?<!key=)\{v\.day\}/.test(text)
   || /\{a\.(date|start)\}/.test(text);
 });
 assert.deepEqual(offenders,[],'use displayDate / displayTime / displayDateTime instead of printing the stored value');
});
