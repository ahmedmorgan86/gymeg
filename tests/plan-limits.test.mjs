import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertStaffRoom,CommercialError} from '../app/lib/licensing.ts';

test('the staff limit refuses one more seat at the cap and allows room below it',()=>{
 const cap={branches:1,members:150,staff:5};
 assert.throws(()=>assertStaffRoom(cap,5),error=>error instanceof CommercialError&&error.code==='staffLimit'&&error.status===403);
 assert.throws(()=>assertStaffRoom(cap,6),error=>error.code==='staffLimit');
 assert.doesNotThrow(()=>assertStaffRoom(cap,4));
});

test('the team route enforces the staff limit on invite and on restore',()=>{
 const route=readFileSync('app/api/team/route.ts','utf8');
 assert.match(route,/import \{licenseState,assertStaffRoom\} from '\.\.\/\.\.\/lib\/licensing'/);
 assert.match(route,/if\(ctx\.license\)assertStaffRoom\(ctx\.license\.limits,await activeStaff\(ctx\.owner,ctx\.tenantId\)\)/,'invite and restore both check the seat count');
 assert.match(route,/\.first<\{n:number\}>\(owner\)/,'the seat count is read inside the club scope, or row-level security hides every seat');
 assert.match(route,/WHERE tenant_id=\? AND NOT revoked AND role<>'owner'/,'the owner seat is not counted against the staff cap');
});
