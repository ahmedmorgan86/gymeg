import {test} from 'node:test';
import assert from 'node:assert/strict';
import {licenseState,licenseGrant,plusMonths,assertGrowth,limits,priceMinor,paidTimeLeftMs} from '../app/lib/licensing.ts';
const now='2026-01-31T12:30:00.000Z';
const base={tenant_id:'a',plan_id:'p',mode:'monthly',status:'active',starts_at:'2026-01-01T00:00:00.000Z',ends_at:'2026-02-28T12:30:00.000Z',maintenance_until:null,limits:{branches:2,members:100,staff:5},revision:0};
test('licenses fail closed when pending, suspended, future or invalid; exact expiry enters grace',()=>{
 assert.equal(licenseState(base,Date.parse(now)).writable,true);
 for(const patch of [{status:'pending'},{status:'suspended'},{starts_at:'2027-01-01'},{starts_at:null},{ends_at:null},{ends_at:'invalid'}])assert.equal(licenseState({...base,...patch},Date.parse(now)).writable,false,JSON.stringify(patch));
 assert.equal(licenseState({...base,mode:'perpetual',ends_at:null,maintenance_until:'2025-01-01'},Date.parse(now)).writable,true);
});
test('calendar renewals preserve UTC time, clamp month ends and stack from unexpired term',()=>{
 assert.equal(plusMonths(now,1),'2026-02-28T12:30:00.000Z');assert.equal(plusMonths('2024-02-29T00:00:00.000Z',12),'2025-02-28T00:00:00.000Z');
 assert.equal(licenseGrant(base,'monthly',now).ends_at,'2026-03-28T12:30:00.000Z');
 assert.equal(licenseGrant({...base,ends_at:'2025-01-01'},'monthly',now).ends_at,'2026-02-28T12:30:00.000Z');
 assert.equal(licenseGrant(base,'trial',now).ends_at,'2026-02-14T12:30:00.000Z', 'the trial is 14 days from 22 December 2026');
 assert.throws(()=>plusMonths(now,0));assert.throws(()=>plusMonths('bad',1));
});
test('perpetual maintenance renews support without expiring core access',()=>{
 assert.throws(()=>licenseGrant(base,'maintenance',now));const current={...base,mode:'perpetual',ends_at:null,maintenance_until:'2027-01-31T12:30:00.000Z'};
 const grant=licenseGrant(current,'maintenance',now);assert.equal(grant.ends_at,null);assert.equal(grant.maintenance_until,'2028-01-31T12:30:00.000Z');
});
test('quota reductions preserve data but reject growth; numeric prices reject unsafe values',()=>{
 assert.doesNotThrow(()=>assertGrowth(base.limits,{branches:4,members:200},{branches:3,members:199}));assert.doesNotThrow(()=>assertGrowth(base.limits,{branches:4,members:200},{branches:4,members:200}));
 assert.throws(()=>assertGrowth(base.limits,{branches:2,members:100},{branches:3,members:100}),/branchLimit/);assert.throws(()=>assertGrowth(base.limits,{branches:2,members:100},{branches:2,members:101}),/memberLimit/);
 for(const value of [-1,1.5,Infinity,NaN,Number.MAX_SAFE_INTEGER])assert.throws(()=>priceMinor(value));assert.equal(priceMinor('',true),null);assert.equal(priceMinor('1234'),1234);
 assert.throws(()=>limits({branches:0,members:100,staff:1}));
});

test('Owner workspace entry can show expired trials without changing license write restrictions',async()=>{const {trialWorkspaceLocked}=await import('../app/lib/licensing.ts');const expired={tenant_id:'club',plan_id:'trial',mode:'trial',status:'active',starts_at:'2000-01-01',ends_at:'2000-02-01',maintenance_until:null,limits:{branches:1,members:10,staff:1},revision:0};assert.equal(trialWorkspaceLocked(expired,true),true);assert.equal(trialWorkspaceLocked(expired,true,false,true),false);assert.equal(trialWorkspaceLocked(expired,false,false,true),false);assert.equal(trialWorkspaceLocked(expired,true,true),false);assert.equal(licenseState(expired).writable,false);});

test('an active license without a start date is read-only and reported as missingStart',async()=>{const {licenseState}=await import('../app/lib/licensing.ts');const lic={...base,status:'active',mode:'monthly',starts_at:null,ends_at:'2099-01-01T00:00:00.000Z'};const s=licenseState(lic);assert.equal(s.writable,false);assert.equal(s.state,'missingStart');assert.equal(licenseState({...lic,starts_at:'2020-01-01T00:00:00.000Z'}).writable,true);});

test('grace: three writable days after the term, then closed; cancelled locks at term end',async()=>{
 const {closedCode,graceDaysLeft,GRACE_DAYS}=await import('../app/lib/licensing.ts');
 assert.equal(GRACE_DAYS,3);
 const ended={...base,ends_at:'2026-02-01T00:00:00.000Z'};
 const during=Date.parse('2026-02-03T12:00:00.000Z');
 assert.equal(licenseState(ended,during).state,'grace');
 assert.equal(licenseState(ended,during).writable,true);
 assert.equal(closedCode(ended,during),null);
 assert.equal(graceDaysLeft(ended,during),1);
 const after=Date.parse('2026-02-04T00:00:00.000Z');
 assert.equal(licenseState(ended,after).state,'expired');
 assert.equal(licenseState(ended,after).writable,false);
 assert.equal(closedCode(ended,after),'subscriptionEnded');
 assert.equal(graceDaysLeft(ended,after),null);
 // Trial gets the same grace, with its own lock code after it.
 assert.equal(licenseState({...ended,mode:'trial'},during).state,'grace');
 assert.equal(closedCode({...ended,mode:'trial'},after),'trialExpired');
 // Stored grace_until wins over the derived window (exceptional extension).
 const extended={...ended,grace_until:'2026-02-10T00:00:00.000Z'};
 assert.equal(licenseState(extended,after).state,'grace');
 // Cancelled: writable to term end, no grace, closed the moment it ends.
 const cancelled={...ended,cancelled_at:'2026-01-20T00:00:00.000Z'};
 assert.equal(licenseState(cancelled,Date.parse('2026-01-25T00:00:00.000Z')).state,'cancelled');
 assert.equal(licenseState(cancelled,Date.parse('2026-01-25T00:00:00.000Z')).writable,true);
 assert.equal(licenseState(cancelled,during).state,'expired');
 assert.equal(closedCode(cancelled,during),'subscriptionEnded');
 // Suspended beats grace.
 assert.equal(closedCode({...ended,status:'suspended'},during),'subscriptionSuspended');
});

test('renewal stacks on the old end in grace and short lock, restarts after a long lock',()=>{
 const ended={...base,ends_at:'2026-02-01T00:00:00.000Z'};
 // In grace (2 days past end): new month extends from 1 Feb, grace is not free term.
 const inGrace=licenseGrant(ended,'monthly','2026-02-03T00:00:00.000Z');
 assert.equal(inGrace.ends_at,'2026-03-01T00:00:00.000Z');
 assert.equal(inGrace.grace_until,'2026-03-04T00:00:00.000Z');
 assert.equal(inGrace.cancelled_at,null);
 // Locked 5 days: the term starts on approval day, so those five dead days are not charged.
 // (This used to stack on the old end, which made a club locked for five days pay for them.)
 assert.equal(licenseGrant(ended,'monthly','2026-02-06T00:00:00.000Z').ends_at,'2026-03-06T00:00:00.000Z');
 // Locked 10 days: starts on approval day, nobody pays for dead days.
 assert.equal(licenseGrant(ended,'monthly','2026-02-11T00:00:00.000Z').ends_at,'2026-03-11T00:00:00.000Z');
 // A trial that has already ended and is inside its grace stacks from the trial end, whatever the
 // new term is: the grace days are free and are not sold as paid term.
 const trial={...base,mode:'trial',ends_at:'2026-02-01T00:00:00.000Z'};
 assert.equal(licenseGrant(trial,'monthly','2026-02-02T00:00:00.000Z').ends_at,'2026-03-01T00:00:00.000Z');
 // Renewing a cancelled licence clears the cancellation.
 const cancelled={...base,cancelled_at:'2026-01-20T00:00:00.000Z'};
 const renewed=licenseGrant(cancelled,'monthly',now);
 assert.equal(renewed.cancelled_at,null);
 assert.equal(renewed.ends_at,'2026-03-28T12:30:00.000Z');
});

test('changing the term keeps the paid time: annual to monthly on day 14 keeps the 351 days',()=>{
 // Pro annual 19,000 taken 1 Jan; switching to monthly on 15 Jan used to restart from 15 Jan and
 // throw away 351 paid days (18,271.23 EGP of the annual price).
 const annual={...base,plan_id:'pro',mode:'annual',starts_at:'2026-01-01T00:00:00.000Z',ends_at:'2027-01-01T00:00:00.000Z'};
 const grant=licenseGrant(annual,'monthly','2026-01-15T00:00:00.000Z');
 const daysLeft=Math.round((Date.parse('2027-01-01T00:00:00.000Z')-Date.parse('2026-01-15T00:00:00.000Z'))/86400000);
 const gained=Math.round((Date.parse(grant.ends_at)-Date.parse('2026-02-15T00:00:00.000Z'))/86400000);
 assert.equal(daysLeft,351);
 assert.equal(gained,351);
 // And the other way: monthly to annual on day 17 keeps the 13 days that were left.
 const monthly={...base,plan_id:'pro',mode:'monthly',starts_at:'2026-01-01T00:00:00.000Z',ends_at:'2026-01-31T00:00:00.000Z'};
 const up=licenseGrant(monthly,'annual','2026-01-18T00:00:00.000Z');
 const upGained=Math.round((Date.parse(up.ends_at)-Date.parse('2027-01-18T00:00:00.000Z'))/86400000);
 assert.equal(upGained,13);
});

test('paying during the trial keeps the trial days that are left',()=>{
 // Trial ends 1 Feb; paying on 12 Jan used to restart the paid term from 12 Jan and lose 20 days.
 const trial={...base,mode:'trial',status:'active',starts_at:'2026-01-02T00:00:00.000Z',ends_at:'2026-02-01T00:00:00.000Z'};
 const grant=licenseGrant(trial,'monthly','2026-01-12T00:00:00.000Z');
 const gained=Math.round((Date.parse(grant.ends_at)-Date.parse('2026-02-12T00:00:00.000Z'))/86400000);
 assert.equal(gained,20);
 assert.equal(grant.starts_at,'2026-01-12T00:00:00.000Z');
});

test('the carry-over the screen promises is the carry-over the grant gives',()=>{
 // 13 days and 9 hours left: the screen must say 13 days, not 14, and the grant must carry exactly
 // the milliseconds the screen named.
 const lic={...base,mode:'annual',starts_at:'2026-01-01T00:00:00.000Z',ends_at:'2027-01-01T09:00:00.000Z'};
 const now='2026-12-19T00:00:00.000Z';
 const ms=paidTimeLeftMs(lic,now);
 assert.equal(Math.floor(ms/86400000),13);
 assert.equal(Math.floor((ms%86400000)/3600000),9);
 const grant=licenseGrant(lic,'monthly',now);
 assert.equal(Date.parse(grant.ends_at)-Date.parse(plusMonths(now,1)),ms);
 // Half a day left still carries; the screen shows it as hours rather than hiding the line.
 const soon={...lic,ends_at:'2026-12-19T12:00:00.000Z'};
 const half=paidTimeLeftMs(soon,now);
 assert.equal(Math.floor(half/86400000),0);
 assert.equal(Math.floor((half%86400000)/3600000),12);
 assert.equal(Date.parse(licenseGrant(soon,'monthly',now).ends_at)-Date.parse(plusMonths(now,1)),half);
});

test('a suspended club keeps its paid days when it changes term',()=>{
 // Suspension stops writes; it does not spend the term. A term change used to zero the carry and
 // restart the new term on the approval day, so a club suspended for a week lost the rest of its year.
 const annual={...base,mode:'annual',status:'suspended',starts_at:'2026-01-01T00:00:00.000Z',ends_at:'2027-01-01T00:00:00.000Z'};
 const now='2026-01-21T00:00:00.000Z';
 const left=paidTimeLeftMs(annual,now);
 assert.equal(left,Date.parse('2027-01-01T00:00:00.000Z')-Date.parse(now),'the paid days are still owed');
 const grant=licenseGrant(annual,'monthly',now);
 const carried=Date.parse(grant.ends_at)-Date.parse(plusMonths(now,1));
 assert.equal(carried,left,'and the new term carries every one of them');
});

test('a term change inside grace stacks from the original end, not from the approval day',()=>{
 // The header comment already said a renewal in grace extends from the original ends_at; the code
 // did that only when the term was unchanged, which sold the free grace days as paid term.
 const ended={...base,mode:'monthly',ends_at:'2026-02-01T00:00:00.000Z'};
 const inGrace=licenseGrant(ended,'annual','2026-02-02T00:00:00.000Z');
 assert.equal(inGrace.ends_at,'2027-02-01T00:00:00.000Z');
});

test('an active licence with no start date is closed, not open for ever',async()=>{
 const {closedCode}=await import('../app/lib/licensing.ts');
 // The hole this closes: `missingStart` is not `expired`, so closedCode answered null and a
 // licence with no start date was readable and writable for ever. It is now closed, with the
 // trial code for a trial and the subscription code for a paid term.
 const noStart={...base,status:'active',mode:'monthly',starts_at:null,ends_at:'2099-01-01T00:00:00.000Z'};
 assert.equal(closedCode(noStart),'subscriptionEnded');
 assert.equal(closedCode({...noStart,mode:'trial'}),'trialExpired');
 // A start date puts it back: the gate must not close a licence that is simply running.
 assert.equal(closedCode({...noStart,starts_at:'2020-01-01T00:00:00.000Z'}),null);
 // Perpetual is untouched, and a pending licence is not "closed" - it is not open yet.
 assert.equal(closedCode({...noStart,mode:'perpetual'}),null);
 assert.equal(closedCode({...noStart,status:'pending'}),null);
});

test('activating a licence with no start date stamps the start (club.update)',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../app/lib/commercial.ts',import.meta.url),'utf8');
 // The write side of the same hole: the platform panel's "activate" used to leave starts_at NULL.
 const sql=source.split('\n').find(line=>line.includes("UPDATE gymos.tenant_licenses SET mode=$1,status=$2"));
 assert.ok(sql,'the club.update licence statement is still in commercial.ts');
 assert.match(sql,/starts_at=CASE WHEN \$2='active' AND starts_at IS NULL THEN now\(\) ELSE starts_at END/);
});
