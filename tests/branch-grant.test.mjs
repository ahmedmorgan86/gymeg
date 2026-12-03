import {readFileSync} from 'node:fs';
import {test} from 'node:test';import assert from 'node:assert/strict';
import {managersCoveringAll,grantedBranchList} from '../app/lib/branch-grant.ts';

const staff=[
 {user:'all',role:'manager',branches:['main']},
 {user:'restricted',role:'manager',branches:['main']},
 {user:'desk',role:'reception',branches:['main']},
];

test('a manager covering every branch is the one that keeps admin when a branch is added',()=>{
 const covered=managersCoveringAll([{...staff[0]},{...staff[1],branches:['second']},{...staff[2]}],['main']);
 assert.deepEqual(covered.map(m=>m.user),['all']);
});

test('a manager the owner already restricted is never widened',()=>{
 assert.deepEqual(managersCoveringAll([{user:'r',role:'manager',branches:['second']}],['main','second']),[]);
});

test('reception staff are never granted branches by this rule',()=>{
 assert.deepEqual(managersCoveringAll([{user:'d',role:'reception',branches:['main']}],['main']),[]);
});

test('a manager with no branches at all is not treated as covering everything',()=>{
 assert.deepEqual(managersCoveringAll([{user:'n',role:'manager',branches:[]}],['main']),[]);
});

test('the granted list appends the new branch once and stays stable on repeat',()=>{
 assert.deepEqual(grantedBranchList(['main'],'b2'),['main','b2']);
 assert.deepEqual(grantedBranchList(['main','b2'],'b2'),['main','b2']);
});

test('no previous branch means no automatic grant',()=>{
 assert.deepEqual(managersCoveringAll([{user:'all',role:'manager',branches:[]}],[]),[]);
});

test('the staff read and the grant write run inside the club owner scope',()=>{
 // An unscoped read is hidden by the row-level policy: the grant would silently
 // do nothing, which is what production did.
 const route=readFileSync('app/api/workspace/route.ts','utf8');
 const at=route.indexOf('async function grantNewBranchToFullManagers(');
 const body=route.slice(at,route.indexOf('\n}',at));
 assert.match(body,/withScope\(owner/);
 assert.match(body,/WHERE owner_id=\$1 AND role='manager' AND revoked=0/);
 assert.match(body,/SET branches=\$1 WHERE owner_id=\$2/);
 assert.match(route,/branchGrant=body\.operation\.type==='branch\.add'/);
});
