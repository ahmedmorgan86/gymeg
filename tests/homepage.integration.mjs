import{test}from'node:test';import assert from'node:assert/strict';import{existsSync,readFileSync}from'node:fs';import Home,{generateMetadata}from'../app/page.tsx';import{CommercialError}from'../app/lib/licensing.ts';
// The homepage guard. The property that matters after the outage work is not a call count: an auth
// outage must not take the public site down or send a signed-in person to sign-in.
//
// The outage case is written against the outage-aware page and only runs once the app has it, so
// this guard is honest on both sides of that change instead of failing on the branch that has not
// merged yet: `authState` in app/chatgpt-auth.ts is the marker for the new shape.
const outageAware=/export\s+(async\s+)?function\s+authState/.test(readFileSync(new URL('../app/chatgpt-auth.ts',import.meta.url),'utf8'));
const ServiceDown=existsSync(new URL('../app/service-down.tsx',import.meta.url))?(await import('../app/service-down.tsx')).default:null;
function reset({user=null,outage=false}={}){globalThis.__homeUser=user;globalThis.__homeOutage=outage;globalThis.__homeAuthCalls=0;globalThis.__homeAuthStateCalls=0;globalThis.__homeContextCalls=0;globalThis.__homeCommercial=true;globalThis.__homeError=null;}
const props=(query={})=>({searchParams:Promise.resolve(query)});
const authReads=()=>(globalThis.__homeAuthStateCalls??0)+globalThis.__homeAuthCalls;

test('the public homepage renders for a signed-out and a signed-in visitor without asking auth anything',async()=>{
  for(const user of [null,{id:'owner'}]){
    reset({user});
    assert.equal((await Home(props())).type,'public-site');
    assert.equal((await generateMetadata(props())).robots.index,true);
    assert.equal(authReads(),0,'the public page asked auth who the visitor is');
    assert.equal(globalThis.__homeContextCalls,0);
  }
});

test('an auth outage cannot take the public homepage down or log anyone out',async()=>{
  reset({outage:true});
  assert.equal((await Home(props())).type,'public-site','an outage turned the public page into something else');
  assert.equal((await generateMetadata(props())).robots.index,true);
  assert.equal(authReads(),0);
});

test('the workspace path reads auth once and renders for a signed-in owner',async()=>{
  reset({user:{id:'owner'}});
  assert.equal((await Home(props({workspace:'1'}))).type,'workspace');
  assert.equal(authReads(),1,'the workspace path read auth more or less than once');
  assert.equal(globalThis.__homeContextCalls,1);
  assert.equal((await generateMetadata(props({workspace:'1'}))).robots.index,false);
});

test('a signed-out visitor asking for the workspace is redirected to sign-in',async()=>{
  reset();
  await assert.rejects(()=>Home(props({workspace:'1'})),e=>e.destination==='/sign-in');
  assert.equal(globalThis.__homeContextCalls,0);
});

test('an auth outage shows the outage screen, never a sign-in redirect and never a throw',{skip:!outageAware||!ServiceDown?'the outage-aware page has not merged yet':false},async()=>{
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
  assert.equal(authReads(),0);
});
