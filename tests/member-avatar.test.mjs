import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoMemberAvatarPath} from '../app/lib/demo-member-avatar.ts';
test('Demo portraits use deterministic, fictional images and never replace a real member photo',()=>{
 assert.equal(demoMemberAvatarPath({id:'sample-full-member-0001',demo:false,name:'أحمد حسن'}),'/demo-members/male-2.jpg');
 assert.equal(demoMemberAvatarPath({id:'demo-uuid-8',demo:true,gender:'female',name:'مريم أحمد'}),'/demo-members/female-1.jpg');
 assert.equal(demoMemberAvatarPath({id:'demo-uuid-8',demo:true,name:'مريم أحمد'}),'/demo-members/female-1.jpg');
 assert.equal(demoMemberAvatarPath({id:'member-real-1',demo:false,name:'أحمد حسن'}),null);
});
test('A stored photo served from a same-origin path renders, and a path can never leave the origin',async()=>{
 const {usableImage}=await import('../app/lib/usable-image.ts');
 assert.equal(usableImage('/api/member-photo?owner=T%201&id=m1&v=abcd1234'),'/api/member-photo?owner=T%201&id=m1&v=abcd1234');
 assert.equal(usableImage('/demo-members/male-2.jpg'),'/demo-members/male-2.jpg');
 assert.equal(usableImage('data:image/webp;base64,AAAA'),'data:image/webp;base64,AAAA');
 assert.equal(usableImage('https://example.test/p.jpg'),'https://example.test/p.jpg');
 assert.equal(usableImage('//evil.example/p.jpg'),null);
 assert.equal(usableImage('/\\evil.example/p.jpg'),null);
 assert.equal(usableImage('javascript:alert(1)'),null);
 assert.equal(usableImage('http://plain.example/p.jpg'),null);
 assert.equal(usableImage(''),null);
});
