import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {permitted,receptionPermitted} from '../app/lib/access.ts';
import {UNRESOLVED_AFTER_MS,unresolvedDue} from '../app/lib/visit-unresolved.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const offline=read('app/use-offline.ts');
const workspaceRoute=read('app/api/workspace/route.ts');

const now='2026-12-16T10:00:00Z';
const op=(s,type,extra={})=>applyOperation(s,{type,branch:'main',...extra},now,'tester',randomUUID);
function fixture(){
  const s=op(emptyState(),'member.save',{name:'Test member',phone:'',joined:'2026-09-01',expires:'2027-11-01'});
  return s;
}

// ---- The one-day unresolved alert ------------------------------------------------------------

const scan='2026-12-14T09:00:00.000Z';
const kept=(extra={})=>({id:'item-1',at:scan,paused:false,operation:{type:'visit.offline',branch:'main',code:'AB-12',at:scan},...extra});

test('the day is measured from the server clock, and no server clock means no alert', () => {
  const day=Date.parse(scan);
  assert.deepEqual(unresolvedDue([kept()],null),[]);
  assert.deepEqual(unresolvedDue([kept()],undefined),[]);
  assert.deepEqual(unresolvedDue([kept()],NaN),[]);
  assert.deepEqual(unresolvedDue([kept()],day+UNRESOLVED_AFTER_MS-1),[],'one millisecond short of a day is not a day');
  assert.equal(unresolvedDue([kept()],day+UNRESOLVED_AFTER_MS).length,1);
});

test('a device clock that is hours out cannot move the day either way', () => {
  const day=Date.parse(scan);
  const slow={...kept(),at:new Date(day-3*3600*1000).toISOString()};
  assert.equal(unresolvedDue([slow],day+3600*1000).length,0,'a slow device clock does not raise the alert early');
  const fast={...kept(),at:new Date(day+3*3600*1000).toISOString()};
  assert.equal(unresolvedDue([fast],day+UNRESOLVED_AFTER_MS+60000).length,0,'a fast device clock does not postpone it past the server day');
});

test('one notice per item, and the notice names the reason code and the scan time', () => {
  const day=Date.parse(scan)+UNRESOLVED_AFTER_MS;
  const due=unresolvedDue([kept({error:'debtBlocked'})],day);
  assert.equal(due.length,1);
  assert.equal(due[0].requestId,'item-1-unresolved');
  assert.match(due[0].detail,/debtBlocked/);
  assert.match(due[0].detail,/2026-12-14T09:00:00\.000Z/);
  assert.deepEqual(unresolvedDue([kept()],day,['item-1']),[],'an item already alerted is not alerted again');
  assert.equal(unresolvedDue([kept({error:undefined,paused:true})],day)[0].detail.startsWith('review'),true);
  assert.equal(unresolvedDue([kept({error:undefined,paused:false})],day)[0].detail.startsWith('waiting'),true);
});

test('the notice request id is not the replay request id, so the visit still replays', () => {
  const due=unresolvedDue([kept()],Date.parse(scan)+UNRESOLVED_AFTER_MS);
  assert.notEqual(due[0].requestId,kept().id);
  assert.match(due[0].requestId,/^[-a-zA-Z0-9]{16,80}$/,'the route accepts the id it is given');
  assert.match(offline,/requestId:notice\.requestId/);
  assert.match(offline,/requestId:item\.id,operation:item\.operation/,'the replay keeps its own request id');
});

test('the client posts the operation once per item, and only marks it after the server took it', () => {
  assert.match(offline,/if\(!response\.ok\)continue;marked\.push\(notice\.id\);/);
  assert.match(offline,/type:'visit\.unresolved'/);
  assert.match(offline,/gymos\.unresolved-alerted:/);
  assert.match(offline,/if\(!packet\|\|packet\.support\|\|typeof packet\.serverNow!=='number'\)return;alertLatest\(\);/);
});

test('visit.unresolved leaves a club event with the reason and the scan time', () => {
  const s=fixture(),id=s.members[0].id;
  const next=op(s,'visit.unresolved',{member:id,at:scan,reason:'waiting; scan '+scan});
  const event=next.events.at(-1);
  assert.equal(event.kind,'visit.unresolved');
  assert.equal(event.subject,id);
  assert.equal(event.actor,'tester');
  assert.match(event.detail,/waiting/);
  assert.match(event.detail,/2026-12-14T09:00:00\.000Z/);
  assert.equal(next.visits.length,0,'an unresolved item never becomes a visit');
});

test('a card-only item resolves its member, and a member the club has since removed still alerts', () => {
  let s=fixture();const id=s.members[0].id;
  s=op(s,'card.issue',{id});const code=s.members[0].card;
  assert.equal(op(s,'visit.unresolved',{code,at:scan,reason:'waiting; scan '+scan}).events.at(-1).subject,id);
  const gone=op(s,'visit.unresolved',{member:'member-deleted',at:scan,reason:'waiting; scan '+scan});
  assert.equal(gone.events.at(-1).subject,'member-deleted','a removed member does not lose the alert');
});

test('an unresolved item with no usable scan time is refused rather than recorded vaguely', () => {
  const s=fixture(),id=s.members[0].id;
  assert.throws(()=>op(s,'visit.unresolved',{member:id,at:'not a time'}),/invalid/);
  assert.throws(()=>op(s,'visit.unresolved',{member:id}),/invalid/);
});

test('the device that kept the scan may raise it, and nobody else', () => {
  assert.equal(receptionPermitted('owner','visit.unresolved'),true);
  assert.equal(receptionPermitted('manager','visit.unresolved'),true);
  assert.equal(receptionPermitted('reception','visit.unresolved',['visit.scan']),true,'the desk that could scan can say it never landed');
  assert.equal(receptionPermitted('reception','visit.unresolved',[]),false);
  assert.equal(receptionPermitted('reception','visit.unresolved',['visit.discard']),false);
  assert.equal(receptionPermitted('coach','visit.unresolved',['visit.scan']),false);
  assert.equal(permitted('reception','visit.unresolved'),false,'it is not a reception permission on its own');
});

test('the applied operation raises exactly one owner alert', () => {
  assert.match(workspaceRoute,/if\(body\.operation\.type==='visit\.unresolved'\)\{/);
  assert.match(workspaceRoute,/notifyOwnerTelegram\('visit unresolved'/);
  assert.equal((workspaceRoute.match(/notifyOwnerTelegram\('visit unresolved'/g)??[]).length,1);
});
