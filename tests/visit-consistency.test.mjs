import {test} from 'node:test';import assert from 'node:assert/strict';
const {visitConsistency,consistencyStrip,visitDays,mondayOf}=await import('../app/lib/visit-consistency.ts');

const series=(from,to,step=1)=>{const out=[];for(let t=Date.parse(from+'T12:00:00Z');t<=Date.parse(to+'T12:00:00Z');t+=step*86400000)out.push(new Date(t).toISOString().slice(0,10));return out;};

test('grid: twelve Monday-to-Sunday weeks ending with the week of today',()=>{
 const grid=visitConsistency([],'2026-03-18',12); // Wednesday
 assert.equal(grid.weeks.length,12);
 assert.equal(grid.weeks.at(-1).start,'2026-03-16','last week starts Monday 16 March');
 assert.equal(grid.weeks[0].start,'2025-12-29','first week starts eleven weeks earlier');
 assert.deepEqual(grid.weeks.at(-1).days,[false,false,false,false,false,false,false],'nothing visited');
 const withVisit=visitConsistency(['2026-03-18'],'2026-03-18');
 assert.deepEqual(withVisit.weeks.at(-1).days,[false,false,true,false,false,false,false],'Wednesday column is index 2');
 for(const week of grid.weeks)assert.equal(week.days.length,7);
});

test('repeated visits in one day count once, and future days never count',()=>{
 const list=visitDays([{day:'2026-03-16'},{day:'2026-03-16'},{day:'2026-03-17'},{day:'nonsense'},{at:'2026-03-18T09:00:00Z'}]);
 assert.deepEqual(list,['2026-03-16','2026-03-17']);
 const grid=visitConsistency([...list,'2026-03-20','2026-03-30'],'2026-03-18');
 assert.equal(grid.visitsThisMonth,2,'only days up to today inside March');
 assert.equal(grid.lastVisitDay,'2026-03-17');
 assert.equal(grid.gapDays,1);
});

test('visits this month uses the club day, across a month boundary',()=>{
 const grid=visitConsistency(['2026-02-28','2026-03-01','2026-03-02'],'2026-03-02');
 assert.equal(grid.visitsThisMonth,2,'February visit is not counted in March');
});

test('streak: the unfinished current week is skipped, not treated as a break',()=>{
 // Visits on 2 and 9 March (both Mondays); today is Wednesday 18 March with none yet.
 const grid=visitConsistency(['2026-03-02','2026-03-09'],'2026-03-18');
 assert.equal(grid.streakWeeks,2,'two finished weeks with a visit, current week skipped');
 // A visit this week extends it.
 assert.equal(visitConsistency(['2026-03-02','2026-03-09','2026-03-17'],'2026-03-18').streakWeeks,3);
 // A whole empty week ends it: today is 25 March, the week of the 16th has nothing.
 assert.equal(visitConsistency(['2026-03-02','2026-03-09'],'2026-03-25').streakWeeks,0);
});

test('streak: one visit in a week is enough, and the run has a ceiling',()=>{
 const grid=visitConsistency(['2026-03-16','2026-03-09','2026-03-02','2026-02-23'],'2026-03-16');
 assert.equal(grid.streakWeeks,4);
 const long=visitConsistency(series('2020-01-06','2026-03-16',3),'2026-03-16');
 assert.ok(long.streakWeeks>100,'every week has a visit');
 const ceiling=visitConsistency(series('2010-01-04','2026-03-16',3),'2026-03-16');
 assert.equal(ceiling.streakWeeks,520,'the run has a ceiling');
});

test('never visited: no gap, no streak, strip says none',()=>{
 const grid=visitConsistency([],'2026-03-18');
 assert.equal(grid.lastVisitDay,null);assert.equal(grid.gapDays,null);assert.equal(grid.streakWeeks,0);
 assert.equal(consistencyStrip([],'2026-03-18').state,'none');
});

test('strip: a fortnight away is drifting; regular visits are steady',()=>{
 assert.equal(consistencyStrip(['2026-03-04'],'2026-03-18').state,'drifting','14 days without a visit');
 assert.equal(consistencyStrip(['2026-03-05'],'2026-03-18').state,'steady','13 days is inside the window');
 const steady=['2026-03-02','2026-03-05','2026-03-09','2026-03-12','2026-03-16'];
 assert.equal(consistencyStrip(steady,'2026-03-18').state,'steady');
 const strip=consistencyStrip(steady,'2026-03-18');
 assert.equal(strip.weeks.length,8);assert.equal(strip.recent,5);
});

test('strip: a member who halved their visits is drifting even inside the fortnight',()=>{
 // Five visits in the four weeks before the last four, one since.
 const before=['2026-02-10','2026-02-12','2026-02-14','2026-02-16','2026-02-18'];
 const strip=consistencyStrip([...before,'2026-03-16'],'2026-03-18');
 assert.equal(strip.state,'drifting');
 assert.equal(strip.recent,1);assert.equal(strip.previous,5);
});

test('weeks run Monday to Sunday whatever day today is',()=>{
 for(const [today,expected] of [['2026-03-16','2026-03-16'],['2026-03-22','2026-03-16'],['2026-03-23','2026-03-23']])
  assert.equal(mondayOf(today),expected,today);
});
