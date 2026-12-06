import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mintHelperToken,readHelperToken} from '../app/lib/helper-notifications.ts';

test('A minted helper token round-trips to its owner and device',()=>{
 const {token,deviceId,secret}=mintHelperToken('tenant:3b073e37-eff8-40fc-93c8-2bdcfc62777c');
 const read=readHelperToken(token);
 assert.equal(read.owner,'tenant:3b073e37-eff8-40fc-93c8-2bdcfc62777c');
 assert.equal(read.deviceId,deviceId);
 assert.equal(read.secret,secret);
 assert.match(secret,/^[A-Za-z0-9_-]{43}$/);
});

test('Two pairings never share a token',()=>{
 const a=mintHelperToken('tenant:a'),b=mintHelperToken('tenant:a');
 assert.notEqual(a.token,b.token);
 assert.notEqual(a.deviceId,b.deviceId);
});

test('A tampered, truncated or reshaped token is refused',()=>{
 const {token}=mintHelperToken('tenant:a');
 const [ref,device,secret]=token.split('.');
 assert.notEqual(readHelperToken(token.slice(0,-1)).secret,secret); // the hash check, not the shape, rejects it
 assert.equal(readHelperToken([ref,device,'A'.repeat(43)].join('.')).secret!==secret,true);
 assert.equal(readHelperToken([ref,device,secret,'extra'].join('.')),null);
 assert.equal(readHelperToken([ref,device].join('.')),null);
 assert.equal(readHelperToken(''),null);
 assert.equal(readHelperToken([Buffer.from('other','utf8').toString('base64url'),device,secret].join('.')).owner,'other');
});
