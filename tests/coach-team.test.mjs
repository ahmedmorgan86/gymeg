import {test} from 'node:test';
import assert from 'node:assert/strict';
import {staffAccess,STAFF_ROLES} from '../app/lib/staff.ts';

const branches=['b1'];

test('the staff role list is the one the invite route and team page use',()=>{
  assert.deepEqual([...STAFF_ROLES],['manager','reception','coach']);
});

test('staff validation accepts a coach and still refuses anything outside the list',()=>{
  assert.deepEqual(staffAccess({user:'u1',name:' Coach One ',role:'coach',branches},branches,'owner'),{user:'u1',name:'Coach One',role:'coach',branches:['b1']});
  assert.equal(staffAccess({user:'u1',name:'x',role:'trainer',branches},branches,'owner'),null);
  assert.equal(staffAccess({user:'u1',name:'x',role:'coach',branches:[]},branches,'owner'),null);
  assert.equal(staffAccess({user:'owner',name:'x',role:'coach',branches},branches,'owner'),null);
});
