import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifiedUser} from '../app/lib/verified-user.ts';
test('Protected identity requires a successful fresh Supabase Auth response',async()=>{let calls=0;const auth={getUser:async()=>{calls++;return{data:{user:{id:'owner',email:'owner@example.invalid',user_metadata:{name:'Owner'}}},error:null};}};assert.equal((await verifiedUser(auth)).userId,'owner');assert.equal((await verifiedUser(auth)).userId,'owner');assert.equal(calls,2);});
test('Invalid, missing and anonymous identities cannot open a workspace',async()=>{for(const result of [{data:{user:{id:'spoofed'}},error:{message:'Invalid JWT'}},{data:{user:null},error:null},{data:{user:{id:'anonymous',is_anonymous:true}},error:null}])assert.equal(await verifiedUser({getUser:async()=>result}),null);});
test('Editable metadata cannot grant a role or change the verified owner identity',async()=>{const result=await verifiedUser({getUser:async()=>({data:{user:{id:'verified-id',email:'member@example.invalid',user_metadata:{name:'Member',role:'owner',userId:'another-owner',branches:['all']}}},error:null})});assert.deepEqual(result,{userId:'verified-id',displayName:'Member',email:'member@example.invalid',fullName:'Member',avatarUrl:null,uploadedAvatar:false});});
// The avatar is the one thing metadata may contribute, and only as an https picture
// or a bounded image data URL. It still cannot touch the identity or the role.
test('Metadata may supply an avatar picture, never an identity or a script URL',async()=>{const base={id:'verified-id',email:'member@example.invalid'};
 const google=await verifiedUser({getUser:async()=>({data:{user:{...base,user_metadata:{name:'Member',picture:'https://lh3.googleusercontent.com/a/x.jpg',role:'owner'}}},error:null})});
 assert.equal(google.avatarUrl,'https://lh3.googleusercontent.com/a/x.jpg');
 assert.equal(google.userId,'verified-id');
 const script=await verifiedUser({getUser:async()=>({data:{user:{...base,user_metadata:{picture:'javascript:alert(1)'}}},error:null})});
 assert.equal(script.avatarUrl,null);
 const huge=await verifiedUser({getUser:async()=>({data:{user:{...base,user_metadata:{gymos_avatar:'data:image/jpeg;base64,'+'A'.repeat(60000)}}},error:null})});
 assert.equal(huge.avatarUrl,null,'an oversized data URL is not an avatar');
 const svg=await verifiedUser({getUser:async()=>({data:{user:{...base,user_metadata:{gymos_avatar:'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='}}},error:null})});
 assert.equal(svg.avatarUrl,null,'only jpeg, png and webp are accepted');
});
