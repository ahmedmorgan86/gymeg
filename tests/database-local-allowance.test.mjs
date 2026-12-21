import {test} from 'node:test';
import assert from 'node:assert/strict';
import {databaseSecurityConfig,isLoopbackOrPrivateHost} from '../app/lib/database.ts';

const url = (host) => `postgresql://user:pass@${host}:5433/gymeg`;

test('loopback and RFC1918 hosts are recognised',()=>{
  for (const host of ['localhost','127.0.0.1','127.8.9.10','::1','10.0.0.7','172.17.0.1','172.31.255.254','192.168.1.5']) {
    assert.equal(isLoopbackOrPrivateHost(host),true,`${host} must count as local`);
  }
  for (const host of ['8.8.8.8','1.1.1.1','172.15.0.1','172.32.0.1','192.169.0.1','db.example.com','supabase.co','11.0.0.1','999.1.1.1']) {
    assert.equal(isLoopbackOrPrivateHost(host),false,`${host} must not count as local`);
  }
});

test('a public address is refused in production even with the flag on',()=>{
  const before=process.env.GYMOS_ALLOW_LOCAL_DB;
  process.env.GYMOS_ALLOW_LOCAL_DB='1';
  try{
    const config=databaseSecurityConfig(url('db.example.com'),'production');
    assert.equal(config.ssl.rejectUnauthorized,true,'a public host keeps full TLS verification');
  }finally{
    if(before===undefined)delete process.env.GYMOS_ALLOW_LOCAL_DB; else process.env.GYMOS_ALLOW_LOCAL_DB=before;
  }
});

test('a private address is accepted only when the flag is on',()=>{
  const before=process.env.GYMOS_ALLOW_LOCAL_DB;
  try{
    delete process.env.GYMOS_ALLOW_LOCAL_DB;
    assert.throws(()=>databaseSecurityConfig(url('172.17.0.1'),'production'),/loopback or private/);
    assert.throws(()=>databaseSecurityConfig(url('127.0.0.1'),'production'),/loopback or private/);
    process.env.GYMOS_ALLOW_LOCAL_DB='1';
    for (const host of ['172.17.0.1','127.0.0.1','10.0.0.7','192.168.1.5']) {
      const config=databaseSecurityConfig(url(host),'production');
      assert.equal(config.ssl,undefined,`${host} connects without TLS when the flag is on`);
    }
  }finally{
    if(before===undefined)delete process.env.GYMOS_ALLOW_LOCAL_DB; else process.env.GYMOS_ALLOW_LOCAL_DB=before;
  }
});

test('development keeps the old behaviour for loopback',()=>{
  const config=databaseSecurityConfig(url('127.0.0.1'),'development');
  assert.equal(config.ssl,undefined);
});
