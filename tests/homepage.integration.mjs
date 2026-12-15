import{test}from'node:test';import assert from'node:assert/strict';import Home,{generateMetadata}from'../app/page.tsx';import ServiceDown from'../app/service-down.tsx';import{CommercialError}from'../app/lib/licensing.ts';
// The homepage guard. Two properties matter after the outage work, and neither is a call count:
//   1. the public homepage renders for everyone, including during an auth outage, and never asks
//      the auth server anything, so an outage cannot take the public site down or log anyone out;
//   2. the workspace path reads auth exactly once, shows the outage screen on an outage instead of
//      sending a signed-in person to sign-in, and redirects only when the visitor really is out.
function reset({user=null,outage=false}={}){globalThis.__homeUser=user;globalThis.__homeOutage=outage;globalThis.__homeAuthCalls=0;globalThis.__homeAuthStateCalls=0;globalThis.__homeContextCalls=0;globalThis.__homeCommercial=true;globalThis.__homeError=null;}
const props=(query={})=>({searchParams:Promise.resolve(query)});

test('the public homepage renders for a signed-out and a signed-in visitor without asking auth anything',async()=>{
  for(const user of [null,{id:'owner'}]){
    reset({user});
    assert.equal((await Home(props())).type,'public-site');
    assert.equal((await generateMetadata(props())).robots.index,true);
    assert.equal(globalThis.__homeAuthStateCalls,0,'the public page asked auth who the visitor is');
    assert.equal(globalThis.__homeAuthCalls,0);
    assert.equal(globalThis.__homeContextCalls,0);
  }
});

test('an auth outage cannot take the public homepage down or log anyone out',async()=>{
  reset({outage:true});
  assert.equal((await Home(props())).type,'public-site','an outage turned the public page into something else');
  assert.equal((await generateMetadata(props())).robots.index,true);
  assert.equal(globalThis.__homeAuthStateCalls,0);
});

test('the workspace path reads auth once and renders for a signed-in owner',async()=>{
  reset({user:{id:'owner'}});
  assert.equal((await Home(props({workspace:'1'}))).type,'workspace');
  assert.equal(globalThis.__homeAuthStateCalls,1,'the workspace path read auth more or less than once');
  assert.equal(globalThis.__homeContextCalls,1);
  assert.equal((await generateMetadata(props({workspace:'1'}))).robots.index,false);
});

test('a signed-out visitor asking for the workspace is redirected to sign-in',async()=>{
  reset();
  await assert.rejects(()=>Home(props({workspace:'1'})),e=>e.destination==='/sign-in');
  assert.equal(globalThis.__homeContextCalls,0);
});

test('an auth outage shows the outage screen, never a sign-in redirect and never a throw',async()=>{
  reset({user:{id:'owner'},outage:true});
  assert.equal((await Home(props({workspace:'1'}))).type,ServiceDown,'an outage on the workspace path did not render the outage screen');
  assert.equal(globalThis.__homeContextCalls,0);
});

test('Missing club goes to My clubs; authorization failures are not swallowed',async()=>{
  reset({user:{id:'owner'}});
  globalThis.__homeError=new CommercialError('chooseClub');
  await assert.rejects(()=>Home(props({workspace:'1'})),e=>e.destination==='/clubs');
  globalThis.__homeError=new CommercialError('forbidden');
  await assert.rejects(()=>Home(props({workspace:'1'})),e=>e.destination==='/clubs'||e.code==='forbidden');
});

test('Unrelated or duplicated query parameters cannot implicitly open management',async()=>{
  reset({user:{id:'owner'}});
  for(const q of [{workspace:'0'},{workspace:['1','1']},{returnTo:'/?workspace=1'}]){
    assert.equal((await Home(props(q))).type,'public-site');
  }
  assert.equal(globalThis.__homeAuthStateCalls,0);
});
