import {test} from 'node:test';import assert from 'node:assert/strict';
import {validateMemberPhotoFile,memberPhotoFromFile} from '../app/lib/member-photo-input.ts';
test('Photo upload accepts bounded raster files and rejects active, empty and oversized files',()=>{for(const type of ['image/jpeg','image/png','image/webp'])assert.doesNotThrow(()=>validateMemberPhotoFile({type,size:1024}));for(const file of [{type:'image/svg+xml',size:20},{type:'text/html',size:20},{type:'image/jpeg',size:0},{type:'image/png',size:12*1024*1024+1}])assert.throws(()=>validateMemberPhotoFile(file));});
test('Upload decodes locally, strips metadata by JPEG encoding and revokes temporary URL on success or decode failure',async()=>{process.env.NEXT_PUBLIC_PHOTO_WEBP='0';const previous={window:globalThis.window,document:globalThis.document,create:URL.createObjectURL,revoke:URL.revokeObjectURL};let revoked=0,fail=false;try{URL.createObjectURL=()=> 'blob:local-test';URL.revokeObjectURL=()=>{revoked++;};globalThis.window={Image:class{naturalWidth=800;naturalHeight=600;set src(value){assert.equal(value,'blob:local-test');queueMicrotask(()=>fail?this.onerror():this.onload());}}};globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return {getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:(type)=>{assert.equal(type,'image/jpeg');return 'data:image/jpeg;base64,/9j/AAAA';}};}};assert.equal(await memberPhotoFromFile(new File(['pixels'],'test.png',{type:'image/png'})),'data:image/jpeg;base64,/9j/AAAA');assert.equal(revoked,1);fail=true;await assert.rejects(()=>memberPhotoFromFile(new File(['bad'],'bad.jpg',{type:'image/jpeg'})),/photoDecode/);assert.equal(revoked,2);}finally{globalThis.window=previous.window;globalThis.document=previous.document;URL.createObjectURL=previous.create;URL.revokeObjectURL=previous.revoke;}});

test('Shared encoder: 320px canvas, q85 first, falls back under cap, photoSize beyond last rung',async()=>{process.env.NEXT_PUBLIC_PHOTO_WEBP='0';
 const {encodeMemberPhoto,MEMBER_PHOTO_MAX,MEMBER_PHOTO_SIZE}=await import('../app/lib/member-photo-input.ts');
 const prefix='data:image/jpeg;base64,/9j/';
 const run=async sizes=>{const calls=[];const previous=document;globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return {width:0,height:0,getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:(type,q)=>{assert.equal(type,'image/jpeg');calls.push(q);return prefix+'A'.repeat(sizes[calls.length-1]-prefix.length);}};}};try{return {calls,result:await encodeMemberPhoto(()=>{})};}finally{globalThis.document=previous;}};
 const ok=await run([MEMBER_PHOTO_MAX,999]);assert.deepEqual(ok.calls,[.85]);assert.equal(ok.result.length,MEMBER_PHOTO_MAX);
 const fell=await run([MEMBER_PHOTO_MAX+1,MEMBER_PHOTO_MAX-9,1]);assert.deepEqual(fell.calls,[.85,.75]);assert.equal(fell.result.length,MEMBER_PHOTO_MAX-9);
 await assert.rejects(()=>run([MEMBER_PHOTO_MAX+1,MEMBER_PHOTO_MAX+1,MEMBER_PHOTO_MAX+1]),/photoSize/);
 assert.equal(MEMBER_PHOTO_SIZE,320);
});

test('Shared encoder with WebP on (default): asks for image/webp at q0.90 first, and still lands on a capped JPEG when the browser cannot encode WebP',async()=>{
 const {encodeMemberPhoto}=await import('../app/lib/member-photo-input.ts');
 delete process.env.NEXT_PUBLIC_PHOTO_WEBP;
 const previous=document;const calls=[];
 const jpeg='data:image/jpeg;base64,/9j/'+'A'.repeat(200);
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:(type,q)=>{calls.push([type,q]);return jpeg;}})};
 try{
  const out=encodeMemberPhoto(()=>{});
  assert.equal(calls[0][0],'image/webp');assert.equal(calls[0][1],0.9);
  assert.ok(out.startsWith('data:image/jpeg'),'a browser that cannot encode WebP still produces the capped JPEG');
 }finally{globalThis.document=previous;}
});
