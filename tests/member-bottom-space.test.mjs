import {test} from 'node:test';import assert from 'node:assert/strict';
import {bottomBarReserve} from '../app/lib/member-bottom-space.ts';
test('A floating member bar reserves its own height, its offset and a gap',()=>{
 // 390x844 shell, 74px bar sitting at the bottom edge: 74 + 16 gap.
 assert.equal(bottomBarReserve(844,770),90);
 // A bar lifted off the bottom edge by 18px plus a 24px system inset reserves both.
 assert.equal(bottomBarReserve(844,728),132);
});
test('A bar with no measurable box or a nonsense viewport reserves nothing',()=>{
 assert.equal(bottomBarReserve(844,844),16);
 assert.equal(bottomBarReserve(Number.NaN,700),0);
 assert.equal(bottomBarReserve(844,Number.NaN),0);
});
