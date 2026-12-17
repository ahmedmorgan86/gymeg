// The manual attendance dialog must say what the save will do. checkinEligibility is the one place that
// decision is made, for the sentence the receptionist reads and for the confirm button, so these cases pin it
// against the rules the server enforces in visit.add (2026-12-17).
import {test} from 'node:test';import assert from 'node:assert/strict';
import {emptyState} from '../app/lib/domain.ts';
import {normalize} from '../app/lib/extensions.ts';
import {checkinEligibility} from '../app/lib/checkin-eligibility.ts';
const today='2026-10-24',now='2026-10-24T09:00:00.000Z';
const plan={id:'pl',name:'شهري',days:30,visits:null,minor:10000,branch:'a',archived:false};
function state(member,extra={}){
  const s=normalize(emptyState());s.branches=[{id:'a',name:'A'}];s.plans=[{...plan}];
  s.settings.reception={autoExitMinutes:120,warningDays:5,blockDebt:false};
  s.members=[{branch:'a',joined:'2026-01-01',demo:false,phone:'01000000000',...member}];
  s.invoices=[];s.payments=[];s.visits=[];
  Object.assign(s,extra);
  return s;
}
const period=(start,end,extra={})=>[{id:'p',plan:'pl',start,end,quotaMode:'days',visits:null,...extra}];

test('an active membership is eligible and shows its state',()=>{
  const s=state({id:'m',name:'عضو',expires:'2026-12-31',membershipPeriods:period('2026-10-01','2026-12-31')});
  const e=checkinEligibility(s,s.members[0],today,true,now);
  assert.equal(e.ok,true);assert.equal(e.state,'ساري');assert.equal(e.reason,null);
});

test('an ended subscription is refused with the reason, before any save',()=>{
  const s=state({id:'m',name:'عضو',expires:'2026-09-30',membershipPeriods:period('2026-09-01','2026-09-30')});
  const e=checkinEligibility(s,s.members[0],today,true,now);
  assert.equal(e.ok,false);assert.equal(e.state,'غير ساري');assert.match(e.reason,/منتهٍ/);
});

test('a freeze covering today is refused and named as frozen',()=>{
  const s=state({id:'m',name:'عضو',expires:'2026-12-31',freezes:[{from:'2026-10-01',to:'2026-12-31'}],membershipPeriods:period('2026-10-01','2026-12-31')});
  const e=checkinEligibility(s,s.members[0],today,true,now);
  assert.equal(e.ok,false);assert.equal(e.state,'مجمّد');
});

test('the club debt block refuses a member who owes, and only when the policy is on',()=>{
  const member={id:'m',name:'عضو',expires:'2026-12-31',membershipPeriods:period('2026-10-01','2026-12-31')};
  const owed={invoices:[{id:'i',member:'m',branch:'a',title:'t',total:10000,due:'2026-10-01',voided:false,allocations:[]}]};
  const blocked=state(member,owed);blocked.settings.reception={...blocked.settings.reception,blockDebt:true};
  const e=checkinEligibility(blocked,blocked.members[0],today,true,now);
  assert.equal(e.ok,false);assert.match(e.reason,/مديونية/);
  const open=state(member,owed);
  assert.equal(checkinEligibility(open,open.members[0],today,true,now).ok,true,'with the policy off the same member is eligible');
});

test('used-up sessions refuse, except a same-day re-entry on a days-counted period, which the server accepts',()=>{
  const member={id:'m',name:'عضو',expires:'2026-12-31',membershipPeriods:period('2026-10-01','2026-12-31',{visits:1})};
  const used={visits:[{id:'v',member:'m',branch:'a',day:'2026-10-20',at:'2026-10-20T08:00:00.000Z',leftAt:'2026-10-20T09:00:00.000Z'}]};
  const s=state(member,used);
  const e=checkinEligibility(s,s.members[0],today,true,now);
  assert.equal(e.ok,false);assert.equal(e.state,'الحصص مستهلكة');
  const sameDay=state(member,{visits:[{id:'v',member:'m',branch:'a',day:today,at:today+'T08:00:00.000Z'}]});
  assert.equal(checkinEligibility(sameDay,sameDay.members[0],today,true,now).ok,true,'already inside today, the server lets the days-counted re-entry through');
});
