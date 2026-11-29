import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const module=(code)=>({url:`data:text/javascript,${encodeURIComponent(code)}`,shortCircuit:true});
registerHooks({
  resolve(specifier,context,next){
    if(specifier==='server-only')return module('export{}');
    try{return next(specifier,context);}
    catch(error){if(error.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',context);throw error;}
  },
});

const {endSupport}=await import('../app/lib/platform-support.ts');
const token='a'.repeat(64);
function client({alreadyEnded=false}={}){
  const queries=[];
  const query=async(sql,params)=>{
    queries.push({sql,params});
    if(sql.includes('pg_advisory_xact_lock'))return{rows:[]};
    if(sql.includes("action='support.started'"))return{rows:[{id:'session-1',tenant_id:'club'}]};
    if(sql.includes("action='support.ended'"))return{rows:alreadyEnded?[{one:1}]:[]};
    if(sql.startsWith('INSERT INTO gymos.commercial_audit'))return{rows:[],rowCount:1};
    throw Error(`Unexpected query: ${sql}`);
  };
  return{queries,query};
}

test('support.stop never requests UPDATE privileges on the append-only audit table',async()=>{
  const c=client();
  assert.deepEqual(await endSupport(c,true,'platform-admin',token),{ok:true,ended:true});
  assert.equal(c.queries.some(q=>/FOR UPDATE/i.test(q.sql)),false,'no SELECT ... FOR UPDATE');
  assert.equal(c.queries.some(q=>q.sql.includes('pg_advisory_xact_lock')),true,'advisory lock retained');
  assert.equal(c.queries.some(q=>q.sql.includes("action='support.ended'")),true,'end event appended');
});

test('support.stop stays idempotent without a row lock',async()=>{
  const c=client({alreadyEnded:true});
  assert.deepEqual(await endSupport(c,true,'platform-admin',token),{ok:true,ended:false});
  assert.equal(c.queries.some(q=>q.sql.startsWith('INSERT INTO')),false,'no duplicate end event');
  assert.equal(c.queries.some(q=>/FOR UPDATE/i.test(q.sql)),false,'no SELECT ... FOR UPDATE');
});
