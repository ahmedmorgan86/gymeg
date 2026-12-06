import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicOrigin, publicUrl} from '../app/lib/public-origin.ts';

test('Public URLs never come from the internal bind address',()=>{
 const previous=process.env.NEXT_PUBLIC_SITE_URL;
 try{
  process.env.NEXT_PUBLIC_SITE_URL='https://gymeg.com';
  const proxied=new Request('http://0.0.0.0:3000/api/auth/google/callback?code=x',{headers:{'x-forwarded-host':'gymeg.com','host':'gymeg.com'}});
  assert.equal(publicOrigin(proxied),'https://gymeg.com','a proxy request reports the public origin');
  assert.equal(publicUrl(proxied,'/api/auth/google/callback').href,'https://gymeg.com/api/auth/google/callback?code=x','query string survives');
  const platform=new Request('https://gymeg-abc.vercel.app/api/auth/google/callback');
  assert.equal(publicOrigin(platform),'https://gymeg.com','a platform hostname is not the public origin');
  const bare=new Request('http://0.0.0.0:3000/sign-in');
  assert.equal(publicOrigin(bare),'https://gymeg.com','an internal address falls back to the site origin');
  const local=new Request('http://localhost:3000/api/auth/google/callback');
  assert.equal(publicOrigin(local),'http://localhost:3000','local development keeps its own origin');
  const testHost=new Request('https://gym.example/api/auth/google/callback');
  assert.equal(publicOrigin(testHost),'https://gym.example','any other public origin is kept');
 }finally{
  if(previous===undefined)delete process.env.NEXT_PUBLIC_SITE_URL;else process.env.NEXT_PUBLIC_SITE_URL=previous;
 }
});
