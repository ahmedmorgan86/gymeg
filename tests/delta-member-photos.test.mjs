import {test} from 'node:test';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {attachMemberPhotos,memberUpsertIds,photoVersion}=await import('../app/lib/delta-member-photos.ts');const {applyWorkspaceDeltas}=await import('../app/lib/workspace-sync.ts');
const ev=(id,extra={})=>({id:'1:members:'+id,revision:2,eventType:'entity.upsert',collection:'members',entityId:id,payload:{id,name:id,...extra}});
test('member upsert deltas carry the versioned photo URL so a new photo shows without a reload',()=>{
 const events=[ev('m1'),ev('m2'),{...ev('m3'),collection:'visits'}];
 assert.deepEqual(memberUpsertIds(events),['m1','m2']);
 const out=attachMemberPhotos(events,'T 1',{m1:'abcd1234abcd1234'});
 assert.equal(out[0].payload.photo,'/api/member-photo?owner=T%201&id=m1&v=abcd1234abcd1234');
 assert.equal('photo' in out[1].payload,false,'member without a stored photo has none');
 assert.equal('photo' in out[2].payload,false);
 const prev={revision:1,state:{members:[{id:'m1',name:'m1',photo:'/api/member-photo?owner=T%201&id=m1&v=old'}]}};
 const next=applyWorkspaceDeltas(prev,out);
 assert.match(next.state.members[0].photo,/v=abcd1234abcd1234$/);
});
test('inline photo in a delta is replaced by the same versioned URL as the full packet and a changed photo changes the URL',()=>{
 const a=attachMemberPhotos([ev('m1',{photo:'data:image/webp;base64,AAA'})],'T',{})[0].payload.photo,b=attachMemberPhotos([ev('m1',{photo:'data:image/webp;base64,BBB'})],'T',{})[0].payload.photo;
 assert.ok(a.endsWith(photoVersion('data:image/webp;base64,AAA')));assert.notEqual(a,b);
});
