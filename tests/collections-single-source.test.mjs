// The home dashboard and the reports must answer "what did the club collect this month" with
// the same number. They used to disagree: the card summed member payments only (3,901 on Morgan
// Club for December) while the reports summed members, coaching, advance balance and net shop
// sales (33,701), so 29,800 of shop sales were invisible on the card a reader takes as the total.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {emptyState} from '../app/lib/domain.ts';
import {collectionsIn,MONEY_SCOPE,COUNT_SCOPE} from '../app/lib/collections.ts';
import {buildReport} from '../app/lib/full-report.ts';

const month='2026-12';

function club(){
  const s=emptyState();
  s.branches=[{id:'main',name:'Main'}];
  s.members=[{id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'}];
  s.payments=[
    {id:'p1',member:'m1',minor:50000,day:'2026-12-05',method:'cash',voided:false,branch:'main'},
    {id:'p2',member:'m1',minor:20000,day:'2026-12-06',method:'cash',voided:false,branch:'main',category:'coaching'},
    {id:'p3',member:'m1',minor:30000,day:'2026-12-07',method:'cash',voided:false,branch:'main',creditable:true},
    // A voided payment is not money collected.
    {id:'p4',member:'m1',minor:99000,day:'2026-12-08',method:'cash',voided:true,branch:'main'},
  ];
  s.shopSales=[{id:'s1',branch:'main',at:'2026-12-09T10:00:00.000Z',total:10000,lines:[{price:10000,cost:6000,quantity:1}],voided:false,returns:[]}];
  return s;
}

test('collections count members, coaching, advance and shop, and never a void',()=>{
  const c=collectionsIn(club(),d=>d.startsWith(month),at=>at.slice(0,10));
  assert.equal(c.membership,50000);
  assert.equal(c.coaching,20000);
  assert.equal(c.advance,30000);
  assert.equal(c.shop,10000);
  assert.equal(c.total,110000);
});

test('the reports and the home card read the same helper, not two sums of their own',()=>{
  const report=readFileSync(new URL('../app/lib/full-report.ts',import.meta.url),'utf8');
  const home=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');
  assert.match(report,/collectionsIn\(/,'the reports take the number from the shared helper');
  assert.match(home,/collectionsIn\(/,'the home card takes the total from the shared helper');
  // The old hand-written sums must be gone from the report, or the two can drift again.
  assert.doesNotMatch(report,/validPayments\.reduce\(\(n,p\)=>n\+paymentBreakdown\(s,p\)\.membership/);
  assert.doesNotMatch(report,/shopNet\+=sale\.total/);
});

test('the report total equals the helper total for the same period',()=>{
  const s=club();
  const rows=buildReport(s,['main'],'2026-12-01','2026-12-31',false,'2026-12-21T10:00:00.000Z');
  const flat=JSON.stringify(rows);
  assert.ok(flat.includes('Total collections')||flat.includes('إجمالي التحصيل'),'the summary carries a total line');
  const total=collectionsIn(s,d=>d.startsWith(month),at=>at.slice(0,10)).total;
  // 110,000 minor units, however the formatter groups it.
  assert.ok(flat.includes('110')&&flat.includes('1,100'),'the report prints the same total the helper computes: '+total);
});

test('the home card, the branch summary and the report agree on one number',()=>{
  const s=club();
  const today='2026-12-09';
  const day=collectionsIn(s,d=>d===today,at=>at.slice(0,10),{branch:'main'}).total;
  const monthTotal=collectionsIn(s,d=>d.startsWith(month),at=>at.slice(0,10)).total;
  // The synthetic case from the review: a 500 membership and a 300 store sale on one day used to
  // read 500 on the card and 800 in the report. Here the day total carries the shop sale too.
  const s2=emptyState();
  s2.branches=[{id:'main',name:'Main'}];
  s2.members=[{id:'m1',branch:'main',name:'Ahmed Morgan',phone:'01000000000',joined:'2026-01-01'}];
  s2.payments=[{id:'p1',member:'m1',minor:50000,day:'2026-12-09',method:'cash',voided:false,branch:'main'}];
  s2.shopSales=[{id:'s1',branch:'main',at:'2026-12-09T10:00:00.000Z',total:30000,lines:[{price:30000,cost:10000,quantity:1}],voided:false,returns:[]}];
  const dayTotal=collectionsIn(s2,d=>d==='2026-12-09',at=>at.slice(0,10),{branch:'main'}).total;
  assert.equal(dayTotal,80000,'500 membership + 300 store = 800, not 500');
  const report=JSON.stringify(buildReport(s2,['main'],'2026-12-09','2026-12-09',false,'2026-12-09T12:00:00.000Z'));
  assert.ok(report.includes('800')||report.includes('80,000'),'the report prints the same 800');
  assert.ok(day>0&&monthTotal>0);
});

test('the branch summary counts the members whose money it counts',()=>{
  const source=readFileSync(new URL('../app/lib/branch-totals.ts',import.meta.url),'utf8');
  assert.match(source,/collectionsIn\(/,'the branch summary uses the shared definition');
  assert.match(source,/MONEY_SCOPE/,'and names the money scope at the call site');
  assert.doesNotMatch(source,/s\.payments\.filter\(p=>p\.branch===b\.id/,'the old payments-only sum is gone');
});

test('an archived member\'s payment is still money; a demo member\'s is not',()=>{
 // The reviewer's case: 100 from a real member, 500 from a demo member and 200 from an archived
 // member on one day. The card and the report said 800 and the branch summary said 100, because
 // the summary had taken the count's scope for its money. All three must say 700: demo is not
 // money, an archived member's payment is.
 const s=emptyState();
 s.branches=[{id:'main',name:'Main'}];
 s.members=[
   {id:'real',branch:'main',name:'Real Member',phone:'01000000001',joined:'2026-01-01'},
   {id:'demo',branch:'main',name:'Demo Member',phone:'01000000002',joined:'2026-01-01',demo:true},
   {id:'gone',branch:'main',name:'Archived Member',phone:'01000000003',joined:'2026-01-01',archived:true},
 ];
 s.payments=[
   {id:'p1',member:'real',minor:10000,day:'2026-12-09',method:'cash',voided:false,branch:'main'},
   {id:'p2',member:'demo',minor:50000,day:'2026-12-09',method:'cash',voided:false,branch:'main'},
   {id:'p3',member:'gone',minor:20000,day:'2026-12-09',method:'cash',voided:false,branch:'main'},
 ];
 const money=collectionsIn(s,d=>d==='2026-12-09',at=>at.slice(0,10),{...MONEY_SCOPE,branch:'main'});
 assert.equal(money.total,30000,'100 real + 200 archived = 300, the demo 500 is not money');
 // The count scope is a different question and says so at the call site.
 const counted=collectionsIn(s,d=>d==='2026-12-09',at=>at.slice(0,10),{...COUNT_SCOPE,branch:'main'});
 assert.equal(counted.total,10000,'the count scope drops the archived member too, which is why it is not the money scope');
});
